import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { APP_VERSION } from "../../shared/constants.js";
import type { ConnectionId } from "../../shared/types.js";
import {
  awsMock,
  createAdapter,
  httpHandlerMock,
  proxyAgentMock,
  resetS3AdapterTestHarnessMocks,
} from "./s3AdapterTestHarness.js";

describe("S3Adapter connection client options", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("constructs endpoint, addressing, TLS, CA, and proxy-aware client options", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-ca-"));
    try {
      const caPath = join(root, "ca.pem");
      await writeFile(caPath, "-----BEGIN CERTIFICATE-----\nfixture\n-----END CERTIFICATE-----");
      const adapter = await createAdapter(
        {},
        {
          endpoint: "https://storage.example.test",
          addressing: "virtual",
          customCaBundlePath: caPath,
          skipTlsVerify: true,
          pinnedBuckets: [],
        },
      );
      awsMock.send.mockResolvedValueOnce({ Buckets: [] });

      await adapter.listBuckets("conn" as ConnectionId);

      const clientConfig = awsMock.clientConfigs[0] as Record<string, unknown>;
      expect(clientConfig.endpoint).toBe("https://storage.example.test");
      expect(clientConfig.region).toBe("us-east-1");
      expect(clientConfig.forcePathStyle).toBe(false);
      expect(clientConfig.customUserAgent).toBe(`Bucky/${APP_VERSION} Electron/unknown`);
      expect(clientConfig.credentials).toEqual(
        expect.objectContaining({
          accessKeyId: "AKIA_TEST",
          secretAccessKey: "secret",
        }),
      );
      expect(clientConfig.requestHandler).toBeDefined();

      expect(httpHandlerMock.configs).toHaveLength(1);
      expect(proxyAgentMock.configs).toHaveLength(2);
      for (const config of proxyAgentMock.configs as Array<{
        httpAgent: { options: Record<string, unknown> };
        httpsAgent: { options: { ca?: Buffer; keepAlive?: boolean; rejectUnauthorized?: boolean } };
        getProxyForUrl: (url: string) => string;
      }>) {
        expect(config.httpAgent.options.keepAlive).toBe(true);
        expect(config.httpsAgent.options.keepAlive).toBe(true);
        expect(config.httpsAgent.options.ca?.toString("utf8")).toContain("BEGIN CERTIFICATE");
        expect(config.httpsAgent.options.rejectUnauthorized).toBe(false);
        expect(config.getProxyForUrl).toBeTypeOf("function");
      }
      const proxyResolver = (
        proxyAgentMock.configs[0] as {
          getProxyForUrl: (url: string) => string;
        }
      ).getProxyForUrl;
      const restoreProxyEnv = setProxyEnvironment({
        http_proxy: "http://http-proxy.example.test:8080",
        https_proxy: "http://https-proxy.example.test:8443",
        no_proxy: "",
      });
      try {
        expect(proxyResolver("http://storage.example.test/bucket")).toBe(
          "http://http-proxy.example.test:8080",
        );
        expect(proxyResolver("https://storage.example.test/bucket")).toBe(
          "http://https-proxy.example.test:8443",
        );

        process.env.no_proxy = "storage.example.test";

        expect(proxyResolver("https://storage.example.test/bucket")).toBe("");
      } finally {
        restoreProxyEnv();
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("omits empty endpoints so provider defaults can resolve", async () => {
    const adapter = await createAdapter(
      {},
      {
        provider: "aws-s3",
        endpoint: "",
        addressing: "virtual",
        pinnedBuckets: [],
      },
    );
    awsMock.send.mockResolvedValueOnce({ Buckets: [] });

    await adapter.listBuckets("conn" as ConnectionId);

    const clientConfig = awsMock.clientConfigs[0] as Record<string, unknown>;
    expect(clientConfig.endpoint).toBeUndefined();
    expect(clientConfig.region).toBe("us-east-1");
    expect(clientConfig.forcePathStyle).toBe(false);
  });

  it("fails validation when a configured custom CA bundle cannot be read", async () => {
    const adapter = await createAdapter(
      {},
      { customCaBundlePath: "/tmp/bucky-missing-ca.pem", status: "verified" },
    );

    const result = await adapter.testConnection("conn" as ConnectionId);

    expect(result).toEqual(
      expect.objectContaining({
        ok: false,
        message: "The configured custom CA bundle could not be read.",
        error: expect.objectContaining({
          category: "tls",
          hint: expect.stringContaining("custom CA bundle path"),
        }),
      }),
    );
    expect(awsMock.send).not.toHaveBeenCalled();
    expect(adapter.configStoreMock.patchConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "error",
        lastValidation: expect.objectContaining({
          ok: false,
          error: expect.objectContaining({ category: "tls" }),
        }),
      }),
    );
    expect(adapter.loggerMock.addDiagnostic).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: "test-connection",
        message: "The configured custom CA bundle could not be read.",
        raw: expect.stringContaining("Custom CA bundle could not be read"),
      }),
    );
  });
});

function setProxyEnvironment(patch: Record<string, string>): () => void {
  const keys = [
    "http_proxy",
    "HTTP_PROXY",
    "https_proxy",
    "HTTPS_PROXY",
    "no_proxy",
    "NO_PROXY",
    "all_proxy",
    "ALL_PROXY",
  ];
  const previous = new Map<string, string | undefined>();
  for (const key of keys) {
    previous.set(key, process.env[key]);
    delete process.env[key];
  }
  Object.assign(process.env, patch);
  return () => {
    for (const key of keys) {
      const value = previous.get(key);
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  };
}
