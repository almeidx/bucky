import { ListBucketsCommand, type S3Client } from "@aws-sdk/client-s3";
import { readFile } from "node:fs/promises";
import { createServer as createHttpServer } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { connect, type Server, type Socket } from "node:net";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ConnectionId, ConnectionMetadata } from "../../shared/types.js";
import { createS3ClientBundle } from "./s3ClientFactory.js";

// Public, test-only key and self-signed certificate, valid from 2020 through 2120.
const certificatePath = fileURLToPath(
  new URL("./fixtures/s3ClientFactoryTls.cert.pem", import.meta.url),
);
const keyPath = fileURLToPath(new URL("./fixtures/s3ClientFactoryTls.key.pem", import.meta.url));
const proxyEnvironmentKeys = [
  "http_proxy",
  "https_proxy",
  "all_proxy",
  "no_proxy",
  "npm_config_http_proxy",
  "npm_config_https_proxy",
  "npm_config_all_proxy",
  "npm_config_proxy",
  "npm_config_no_proxy",
];

describe("S3 endpoint TLS over real connections", () => {
  const clients: S3Client[] = [];
  const serverClosers: (() => Promise<void>)[] = [];

  beforeEach(() => {
    for (const name of proxyEnvironmentKeys) {
      vi.stubEnv(name, "");
      vi.stubEnv(name.toUpperCase(), "");
    }
    vi.stubEnv("NODE_TLS_REJECT_UNAUTHORIZED", "1");
    vi.stubEnv("AWS_MAX_ATTEMPTS", "1");
  });

  afterEach(async () => {
    try {
      for (const client of clients.splice(0)) {
        client.destroy();
      }
      await Promise.all(serverClosers.splice(0).map((close) => close()));
    } finally {
      vi.unstubAllEnvs();
    }
  });

  describe.each(["direct", "HTTP CONNECT proxy"])("%s", (route) => {
    it("rejects an untrusted endpoint by default", async () => {
      const { endpoint, proxy } = await startRoute();
      await expect(listBuckets(endpoint.url, {})).rejects.toMatchObject({
        code: "DEPTH_ZERO_SELF_SIGNED_CERT",
      });
      expect(endpoint.requests).toBe(0);
      expect(proxy?.connectRequests ?? []).toEqual(
        route === "direct" ? [] : [new URL(endpoint.url).host],
      );
    });

    it.each([
      {
        setting: "a custom endpoint CA",
        tls: { customCaBundlePath: certificatePath },
      },
      {
        setting: "explicitly skipped endpoint verification",
        tls: { skipTlsVerify: true },
      },
    ])("honors $setting", async ({ tls }) => {
      const { endpoint, proxy } = await startRoute();
      await expect(listBuckets(endpoint.url, tls)).resolves.toMatchObject({
        Buckets: [{ Name: "local-test-bucket" }],
      });
      expect(endpoint.requests).toBe(1);
      expect(proxy?.connectRequests ?? []).toEqual(
        route === "direct" ? [] : [new URL(endpoint.url).host],
      );
    });

    async function startRoute() {
      const endpoint = await startEndpoint();
      const proxy = route === "HTTP CONNECT proxy" ? await startProxy(endpoint.url) : undefined;
      if (proxy) {
        vi.stubEnv("https_proxy", proxy.url);
      }

      return { endpoint, proxy };
    }
  });

  it("keeps NO_PROXY bypasses while applying the endpoint CA", async () => {
    const endpoint = await startEndpoint();
    const proxy = await startProxy(endpoint.url);
    vi.stubEnv("HTTPS_PROXY", proxy.url);
    vi.stubEnv("NO_PROXY", "127.0.0.1");

    await expect(
      listBuckets(endpoint.url, { customCaBundlePath: certificatePath }),
    ).resolves.toMatchObject({
      Buckets: [{ Name: "local-test-bucket" }],
    });
    expect(endpoint.requests).toBe(1);
    expect(proxy.connectRequests).toEqual([]);
  });

  it.each([
    { setting: "a custom endpoint CA", tls: { customCaBundlePath: certificatePath } },
    { setting: "skipped endpoint verification", tls: { skipTlsVerify: true } },
  ])("does not trust an HTTPS proxy because of $setting", async ({ tls }) => {
    const endpoint = await startEndpoint();
    // Sharing the test certificate ensures that forwarding the endpoint CA to the
    // proxy would incorrectly trust the proxy, making this regression observable.
    const proxy = await startProxy(endpoint.url, true);
    vi.stubEnv("https_proxy", proxy.url);

    await expect(listBuckets(endpoint.url, tls)).rejects.toMatchObject({
      code: "DEPTH_ZERO_SELF_SIGNED_CERT",
    });
    expect(proxy.connectRequests).toEqual([]);
    expect(endpoint.requests).toBe(0);
  });

  async function listBuckets(
    endpoint: string,
    tls: Partial<Pick<ConnectionMetadata, "customCaBundlePath" | "skipTlsVerify">>,
  ) {
    const { client } = await createS3ClientBundle({
      connection: {
        id: "local-tls-test" as ConnectionId,
        displayName: "Local TLS test",
        provider: "custom",
        endpoint,
        region: "us-east-1",
        addressing: "path",
        maskedAccessKeyId: "TEST",
        skipTlsVerify: false,
        acceptedHttpWarning: false,
        acceptedTlsWarning: false,
        pinnedBuckets: [],
        bucketRegions: {},
        status: "verified",
        secretStorage: "keyring",
        createdAt: "2026-09-09T00:00:00.000Z",
        updatedAt: "2026-09-09T00:00:00.000Z",
        ...tls,
      },
      secret: { accessKeyId: "TEST", secretAccessKey: "TEST" },
    });
    clients.push(client);
    return client.send(new ListBucketsCommand({}), { abortSignal: AbortSignal.timeout(3_000) });
  }

  async function startEndpoint() {
    const state = { url: "", requests: 0 };
    const server = createHttpsServer(await certificate(), (_request, response) => {
      state.requests += 1;
      response.writeHead(200, { "content-type": "application/xml" });
      response.end(
        '<ListAllMyBucketsResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Buckets><Bucket><Name>local-test-bucket</Name></Bucket></Buckets></ListAllMyBucketsResult>',
      );
    });
    state.url = `https://127.0.0.1:${await listen(server)}`;
    return state;
  }

  async function startProxy(endpoint: string, secure = false) {
    const target = new URL(endpoint);
    const server = secure ? createHttpsServer(await certificate()) : createHttpServer();
    const state = { url: "", connectRequests: [] as string[] };
    const upstreamSockets = new Set<Socket>();
    server.on("connect", (request, downstream, head) => {
      state.connectRequests.push(request.url ?? "");
      if (request.url !== target.host) {
        downstream.end("HTTP/1.1 502 Bad Gateway\r\n\r\n");
        return;
      }
      const upstream = connect(Number(target.port), "127.0.0.1");
      upstreamSockets.add(upstream);
      upstream.on("error", () => downstream.destroy());
      downstream.on("error", () => upstream.destroy());
      upstream.on("close", () => {
        upstreamSockets.delete(upstream);
        downstream.destroy();
      });
      downstream.on("close", () => upstream.destroy());
      upstream.on("connect", () => {
        downstream.write("HTTP/1.1 200 Connection Established\r\n\r\n");
        upstream.write(head);
        downstream.pipe(upstream);
        upstream.pipe(downstream);
      });
    });
    state.url = `${secure ? "https" : "http"}://127.0.0.1:${await listen(server, upstreamSockets)}`;
    return state;
  }

  async function certificate() {
    const [cert, key] = await Promise.all([readFile(certificatePath), readFile(keyPath)]);
    return { cert, key };
  }

  async function listen(server: Server, sockets = new Set<Socket>()) {
    server.on("connection", (socket) => {
      sockets.add(socket);
      socket.on("close", () => sockets.delete(socket));
    });
    serverClosers.push(async () => {
      for (const socket of sockets) {
        socket.destroy();
      }
      if (server.listening) {
        await new Promise<void>((resolve, reject) => {
          server.close((error) => (error ? reject(error) : resolve()));
        });
      }
    });
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Local TLS fixture did not listen on a TCP port.");
    }
    return address.port;
  }
});
