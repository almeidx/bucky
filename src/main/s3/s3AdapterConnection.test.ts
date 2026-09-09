import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { APP_VERSION } from "../../shared/constants.js";
import { connectionConcurrency } from "../../shared/modelDefaults.js";
import type { ConnectionId, ConnectionMetadata } from "../../shared/types.js";
import { ConfigStore } from "../config/configStore.js";
import { createConnectionInput, useTempConfigDir } from "../config/configStoreTestHarness.js";
import type { Logger } from "../logging/logger.js";
import { SecretStore } from "../security/secretStore.js";
import {
  awsMock,
  createAdapter,
  httpHandlerMock,
  proxyAgentMock,
  resetS3AdapterTestHarnessMocks,
} from "./s3AdapterTestHarness.js";

describe("S3Adapter connection", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  describe("validation", () => {
    it("marks an unverified connection verified after a successful prefix list", async () => {
      const adapter = await createAdapter({}, { status: "unverified" });
      awsMock.send.mockResolvedValueOnce({
        Contents: [{ Key: "manifest.json", Size: 10 }],
        IsTruncated: false,
      });

      await adapter.listPrefix({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        prefix: "",
      });

      expect(adapter.configStoreMock.patchConnectionValidation).toHaveBeenCalledWith(
        adapter.configStoreMock.findConnection("conn" as ConnectionId),
        expect.objectContaining({
          ok: true,
          message: "Successfully listed bucket/",
        }),
      );
    });

    it("does not rewrite already verified connections after a successful prefix list", async () => {
      const adapter = await createAdapter({}, { status: "verified" });
      awsMock.send.mockResolvedValueOnce({
        Contents: [{ Key: "manifest.json", Size: 10 }],
        IsTruncated: false,
      });

      await adapter.listPrefix({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        prefix: "",
      });

      expect(adapter.configStoreMock.patchConnectionValidation).not.toHaveBeenCalled();
    });

    it("validates connections and pinned buckets", async () => {
      const adapter = await createAdapter({}, { pinnedBuckets: ["manual"] });
      awsMock.send
        .mockResolvedValueOnce({ Buckets: [{ Name: "visible" }] })
        .mockResolvedValueOnce({});

      const result = await adapter.testConnection("conn" as ConnectionId);

      expect(result.ok).toBe(true);
      expect(result.buckets?.map((bucket) => bucket.name)).toEqual(["visible", "manual"]);
    });

    it("normalizes validation connection ids before provider reads and diagnostics", async () => {
      const adapter = await createAdapter({}, { pinnedBuckets: [] });
      awsMock.send.mockResolvedValueOnce({ Buckets: [] });

      const result = await adapter.testConnection(" conn " as ConnectionId);

      expect(result).toEqual(
        expect.objectContaining({
          ok: true,
          message: "Connected. 0 bucket(s) visible or pinned.",
        }),
      );
      expect(adapter.configStoreMock.findConnection).toHaveBeenCalledWith("conn");
      expect(adapter.loggerMock.addDiagnostic).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId: "conn",
          operation: "test-connection",
        }),
      );
    });

    it("keeps Test Connection pinned buckets verified through minimal-list fallback", async () => {
      const adapter = await createAdapter({}, { pinnedBuckets: ["manual"] });
      awsMock.send
        .mockResolvedValueOnce({ Buckets: [] })
        .mockRejectedValueOnce({ name: "AccessDenied", message: "HeadBucket denied" })
        .mockResolvedValueOnce({ Contents: [], IsTruncated: false });

      const result = await adapter.testConnection("conn" as ConnectionId);

      expect(result).toEqual(
        expect.objectContaining({
          ok: true,
          buckets: [
            {
              name: "manual",
              status: "verified",
              manuallyPinned: true,
            },
          ],
        }),
      );
      expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
        "ListBucketsCommand",
        "HeadBucketCommand",
        "ListObjectsV2Command",
      ]);
      expect(adapter.configStoreMock.patchConnectionValidation).toHaveBeenCalledWith(
        adapter.configStoreMock.findConnection("conn" as ConnectionId),
        expect.objectContaining({
          ok: true,
          buckets: [
            expect.objectContaining({
              name: "manual",
              status: "verified",
            }),
          ],
        }),
      );
    });
  });

  describe("validation failures", () => {
    it("records malformed validation ids without touching stores or provider clients", async () => {
      const adapter = await createAdapter();

      const result = await adapter.testConnection(" " as ConnectionId);

      expect(result).toEqual(
        expect.objectContaining({
          ok: false,
          message: "Connection id must not be empty.",
          error: expect.objectContaining({ category: "unknown" }),
        }),
      );
      expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
      expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
      expect(awsMock.clientConfigs).toEqual([]);
      expect(awsMock.send).not.toHaveBeenCalled();
      expect(adapter.loggerMock.addDiagnostic).toHaveBeenCalledWith(
        expect.objectContaining({
          operation: "test-connection",
          message: "Connection id must not be empty.",
        }),
      );
    });

    it("fails Test Connection when bucket discovery reports a signature error", async () => {
      const adapter = await createAdapter({}, { pinnedBuckets: ["manual"], status: "verified" });
      awsMock.send.mockRejectedValueOnce({
        name: "SignatureDoesNotMatch",
        message: "The request signature did not match.",
        $metadata: { httpStatusCode: 403, requestId: "REQ-SIG" },
      });

      const result = await adapter.testConnection("conn" as ConnectionId);

      expect(result).toEqual(
        expect.objectContaining({
          ok: false,
          error: expect.objectContaining({
            category: "signature",
            providerRequestId: "REQ-SIG",
          }),
        }),
      );
      expect(adapter.configStoreMock.patchConnectionValidation).toHaveBeenCalledWith(
        adapter.configStoreMock.findConnection("conn" as ConnectionId),
        expect.objectContaining({
          ok: false,
          error: expect.objectContaining({ category: "signature" }),
        }),
      );
      expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
        "ListBucketsCommand",
      ]);
    });

    it("records failed validation when stored credentials are unavailable", async () => {
      const adapter = await createAdapter({}, { status: "verified" }, async () => {
        throw new Error("No stored credentials for this connection.");
      });

      const result = await adapter.testConnection("conn" as ConnectionId);

      expect(result).toEqual(
        expect.objectContaining({
          ok: false,
          message: "No stored credentials are available for this connection.",
          error: expect.objectContaining({
            category: "credentials-unavailable",
            hint: expect.stringContaining("Re-enter"),
          }),
        }),
      );
      expect(adapter.configStoreMock.patchConnectionValidation).toHaveBeenCalledWith(
        adapter.configStoreMock.findConnection("conn" as ConnectionId),
        expect.objectContaining({
          ok: false,
          error: expect.objectContaining({ category: "credentials-unavailable" }),
        }),
      );
      expect(adapter.loggerMock.addDiagnostic).toHaveBeenCalledWith(
        expect.objectContaining({
          operation: "test-connection",
          message: "No stored credentials are available for this connection.",
          raw: expect.stringContaining("No stored credentials"),
        }),
      );
    });

    it("reports missing validation connections without persisting stale status", async () => {
      const adapter = await createAdapter();
      adapter.configStoreMock.findConnection.mockReturnValue(
        undefined as unknown as ConnectionMetadata,
      );

      const result = await adapter.testConnection("missing" as ConnectionId);

      expect(result).toEqual(
        expect.objectContaining({
          ok: false,
          message: "Connection not found.",
          error: expect.objectContaining({ category: "unknown" }),
        }),
      );
      expect(adapter.configStoreMock.patchConnectionValidation).not.toHaveBeenCalled();
      expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
      expect(awsMock.clientConfigs).toEqual([]);
      expect(awsMock.send).not.toHaveBeenCalled();
      expect(adapter.loggerMock.addDiagnostic).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId: "missing",
          operation: "test-connection",
          endpoint: undefined,
          region: undefined,
          message: "Connection not found.",
        }),
      );
    });
  });

  describe("validation races", () => {
    const temp = useTempConfigDir();

    async function createStoredAdapter() {
      const { S3Adapter } = await import("./s3Adapter.js");
      const store = new ConfigStore(temp.paths);
      await store.load();
      const created = await store.upsertConnection(createConnectionInput());
      await store.patchConnection({
        ...created,
        secretStorage: "plaintext",
        plaintextSecret: {
          accessKeyId: "original-key",
          secretAccessKey: "original-secret",
          disclosureAcceptedAt: created.createdAt,
        },
      });
      const secretStore = new SecretStore(store);
      const logger = {
        addDiagnostic: vi.fn<Logger["addDiagnostic"]>(),
        warn: vi.fn<Logger["warn"]>(),
      } as unknown as Logger;
      return {
        adapter: new S3Adapter(store, secretStore, logger),
        store,
        secretStore,
        id: created.id,
      };
    }

    for (const operation of ["discovery success", "discovery failure", "prefix listing"] as const) {
      it.each(["edit", "remove"] as const)(
        `preserves a connection %s while ${operation} is pending`,
        async (mutation) => {
          const { adapter, store, id } = await createStoredAdapter();
          const started = Promise.withResolvers<void>();
          const gate = Promise.withResolvers<void>();
          awsMock.send.mockImplementationOnce(async () => {
            started.resolve();
            await gate.promise;
            if (operation === "discovery failure") {
              throw { name: "SignatureDoesNotMatch", message: "Old credentials rejected." };
            }
            return { Buckets: [], Contents: [], IsTruncated: false };
          });
          const pending =
            operation === "prefix listing"
              ? adapter.listPrefix({ connectionId: id, bucket: "bucket", prefix: "" })
              : adapter.testConnection(id);

          try {
            await started.promise;
            if (mutation === "remove") {
              await store.removeConnection(id);
            } else {
              const edited = await store.upsertConnection({
                id,
                displayName: "Edited connection",
                endpoint: "https://edited.example.test",
                region: "eu-west-1",
                pinnedBuckets: ["new-bucket"],
                secret: { accessKeyId: "edited-key", secretAccessKey: "edited-secret" },
              });
              await store.patchConnection({
                ...edited,
                secretStorage: "safe-storage",
                safeStorageSecret: {
                  version: 1,
                  ciphertext: Buffer.from("new-encrypted-secret").toString("base64"),
                },
                plaintextSecret: undefined,
              });
            }
            const expected = store.snapshot;
            gate.resolve();
            await pending;

            expect(store.snapshot).toEqual(expected);
            expect(await new ConfigStore(temp.paths).load()).toEqual(expected);
          } finally {
            gate.resolve();
            await pending;
          }
        },
      );
    }

    it("does not mark edited credentials failed when an old credential load rejects", async () => {
      const { adapter, store, secretStore, id } = await createStoredAdapter();
      const started = Promise.withResolvers<void>();
      const gate = Promise.withResolvers<void>();
      vi.spyOn(secretStore, "loadSecret").mockImplementationOnce(async () => {
        started.resolve();
        await gate.promise;
        throw new Error("No stored credentials for this connection.");
      });
      const pending = adapter.testConnection(id);

      try {
        await started.promise;
        await store.upsertConnection({ id, displayName: "Edited during credential load" });
        const expected = store.snapshot;
        gate.resolve();

        expect((await pending).ok).toBe(false);
        expect(store.snapshot).toEqual(expected);
        expect(await new ConfigStore(temp.paths).load()).toEqual(expected);
      } finally {
        gate.resolve();
        await pending;
      }
    });

    it("preserves credential metadata refreshed while building the tested client", async () => {
      const { adapter, store, secretStore, id } = await createStoredAdapter();
      const started = Promise.withResolvers<void>();
      const gate = Promise.withResolvers<void>();
      vi.spyOn(secretStore, "loadSecret").mockImplementationOnce(async () => {
        started.resolve();
        await gate.promise;
        return { accessKeyId: "original-key", secretAccessKey: "original-secret" };
      });
      awsMock.send.mockResolvedValueOnce({ Buckets: [] });
      const pending = adapter.testConnection(id);

      try {
        await started.promise;
        await store.patchConnection({
          ...store.findConnection(id)!,
          secretStorage: "safe-storage",
          safeStorageSecret: {
            version: 1,
            ciphertext: Buffer.from("refreshed-secret").toString("base64"),
          },
          plaintextSecret: undefined,
        });
        const expected = store.snapshot;
        gate.resolve();

        expect((await pending).ok).toBe(true);
        expect(store.snapshot).toEqual(expected);
        expect(await new ConfigStore(temp.paths).load()).toEqual(expected);
      } finally {
        gate.resolve();
        await pending;
      }
    });
  });

  describe("client options", () => {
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
        const handlerConfig = httpHandlerMock.configs[0] as {
          httpsAgent: { options: { ca?: Buffer; rejectUnauthorized?: boolean } };
        };
        expect(handlerConfig.httpsAgent.options.ca?.toString("utf8")).toContain(
          "BEGIN CERTIFICATE",
        );
        expect(handlerConfig.httpsAgent.options.rejectUnauthorized).toBe(false);
        for (const config of proxyAgentMock.configs as Array<{
          httpAgent: { options: Record<string, unknown> };
          httpsAgent: {
            options: { ca?: Buffer; keepAlive?: boolean; rejectUnauthorized?: boolean };
          };
          getProxyForUrl: (url: string) => string;
        }>) {
          expect(config.httpAgent.options.keepAlive).toBe(true);
          expect(config.httpsAgent.options.keepAlive).toBe(true);
          expect(config.httpsAgent.options.ca?.toString("utf8")).toContain("BEGIN CERTIFICATE");
          expect(config.httpsAgent.options.rejectUnauthorized).toBe(false);
          expect(config.getProxyForUrl).toBeTypeOf("function");
          expect(config).not.toHaveProperty("ca");
          expect(config).not.toHaveProperty("rejectUnauthorized");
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
      expect(adapter.configStoreMock.patchConnectionValidation).toHaveBeenCalledWith(
        adapter.configStoreMock.findConnection("conn" as ConnectionId),
        expect.objectContaining({
          ok: false,
          error: expect.objectContaining({ category: "tls" }),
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

  describe("SDK limiter", () => {
    it("bounds direct SDK sends per connection", async () => {
      const adapter = await createAdapter();
      const gate = Promise.withResolvers<void>();
      let active = 0;
      let maxActive = 0;
      let started = 0;
      const saturated = Promise.withResolvers<void>();
      awsMock.send.mockImplementation(async () => {
        started += 1;
        active += 1;
        maxActive = Math.max(maxActive, active);
        if (started === connectionConcurrency()) {
          saturated.resolve();
        }
        await gate.promise;
        active -= 1;
        return { Contents: [], IsTruncated: false };
      });
      const calls = Array.from({ length: connectionConcurrency() + 1 }, (_item, index) =>
        adapter.listPrefix({
          connectionId: "conn" as ConnectionId,
          bucket: "bucket",
          prefix: `prefix-${index}/`,
        }),
      );

      try {
        await saturated.promise;
        expect(started).toBe(connectionConcurrency());
        expect(maxActive).toBe(connectionConcurrency());
      } finally {
        gate.resolve();
        await Promise.allSettled(calls);
      }

      expect(started).toBe(connectionConcurrency() + 1);
      expect(maxActive).toBe(connectionConcurrency());
    });

    it("keeps direct SDK pools isolated per connection", async () => {
      const adapter = await createAdapter();
      const primaryGate = Promise.withResolvers<void>();
      const primarySaturated = Promise.withResolvers<void>();
      const secondaryStartedSignal = Promise.withResolvers<void>();
      const secondaryConnectionId = "conn-secondary" as ConnectionId;
      let activePrimary = 0;
      let secondaryStarted = false;
      awsMock.send.mockImplementation(async (command: { input?: { Prefix?: string } }) => {
        if (command.input?.Prefix?.startsWith("primary-")) {
          activePrimary += 1;
          if (activePrimary === connectionConcurrency()) {
            primarySaturated.resolve();
          }
          await primaryGate.promise;
          activePrimary -= 1;
          return { Contents: [], IsTruncated: false };
        }
        if (command.input?.Prefix === "secondary/") {
          secondaryStarted = true;
          secondaryStartedSignal.resolve();
        }
        return { Contents: [], IsTruncated: false };
      });
      const primaryCalls = Array.from({ length: connectionConcurrency() }, (_item, index) =>
        adapter.listPrefix({
          connectionId: "conn" as ConnectionId,
          bucket: "bucket",
          prefix: `primary-${index}/`,
        }),
      );

      try {
        await primarySaturated.promise;
        const secondaryCall = adapter.listPrefix({
          connectionId: secondaryConnectionId,
          bucket: "bucket",
          prefix: "secondary/",
        });
        await secondaryStartedSignal.promise;
        await secondaryCall;
      } finally {
        primaryGate.resolve();
        await Promise.allSettled(primaryCalls);
      }

      expect(secondaryStarted).toBe(true);
    });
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
