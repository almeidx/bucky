import { afterEach, describe, expect, it, vi } from "vitest";
import type { ConnectionId, ConnectionMetadata, SecretPayload } from "../../shared/types.js";
import type { ConfigStore } from "../config/configStore.js";
import type { Logger } from "../logging/logger.js";
import type { SecretStore } from "../security/secretStore.js";
import { S3AdapterRuntime } from "./s3AdapterRuntime.js";

const connectionId = "connection-1" as ConnectionId;
const runtimes: S3AdapterRuntime[] = [];

afterEach(() => {
  for (const runtime of runtimes.splice(0)) {
    runtime.invalidate();
  }
});

describe("S3AdapterRuntime client cache", () => {
  it("reuses a client for the same connection and effective region", async () => {
    const { loadSecret, runtime } = createRuntimeHarness();

    const first = await runtime.bundle(connectionId, "default-bucket");
    const second = await runtime.bundle(connectionId, "default-bucket");

    expect(second.client).toBe(first.client);
    expect(loadSecret).toHaveBeenCalledOnce();
  });

  it("caches different effective regions independently", async () => {
    const { loadSecret, runtime } = createRuntimeHarness({
      bucketRegions: { regional: "eu-west-1" },
    });

    const defaultRegion = await runtime.bundle(connectionId, "default-bucket");
    const regional = await runtime.bundle(connectionId, "regional");

    expect(regional.client).not.toBe(defaultRegion.client);
    await expect(runtime.bundle(connectionId, "default-bucket")).resolves.toMatchObject({
      client: defaultRegion.client,
    });
    await expect(runtime.bundle(connectionId, "regional")).resolves.toMatchObject({
      client: regional.client,
    });
    expect(loadSecret).toHaveBeenCalledTimes(2);
  });

  it("rebuilds and destroys the stale client when the connection fingerprint changes", async () => {
    const { loadSecret, runtime, updateConnection } = createRuntimeHarness();
    const first = await runtime.bundle(connectionId);
    const destroy = vi.spyOn(first.client, "destroy");

    updateConnection({ endpoint: "https://changed.example.test" });
    const second = await runtime.bundle(connectionId);

    expect(second.client).not.toBe(first.client);
    expect(destroy).toHaveBeenCalledOnce();
    expect(loadSecret).toHaveBeenCalledTimes(2);
  });

  it("rebuilds and destroys a client after explicit invalidation", async () => {
    const { loadSecret, runtime } = createRuntimeHarness();
    const first = await runtime.bundle(connectionId);
    const destroy = vi.spyOn(first.client, "destroy");

    runtime.invalidate(connectionId);
    const second = await runtime.bundle(connectionId);

    expect(second.client).not.toBe(first.client);
    expect(destroy).toHaveBeenCalledOnce();
    expect(loadSecret).toHaveBeenCalledTimes(2);
  });

  it("restarts a cached lookup invalidated while awaiting its client", async () => {
    const { loadSecret, runtime } = createRuntimeHarness();
    const first = await runtime.bundle(connectionId);
    const destroy = vi.spyOn(first.client, "destroy");

    const waiting = runtime.bundle(connectionId);
    runtime.invalidate(connectionId);
    const second = await waiting;

    expect(second.client).not.toBe(first.client);
    expect(destroy).toHaveBeenCalledOnce();
    expect(loadSecret).toHaveBeenCalledTimes(2);
  });

  it("restarts a pending client build invalidated before it resolves", async () => {
    const secretGate = deferred<SecretPayload>();
    const { loadSecret, runtime } = createRuntimeHarness({}, async () => secretGate.promise);

    const pending = runtime.bundle(connectionId);
    runtime.invalidate(connectionId);
    secretGate.resolve({ accessKeyId: "AKIA_TEST", secretAccessKey: "secret" });
    const rebuilt = await pending;

    await expect(runtime.bundle(connectionId)).resolves.toMatchObject({ client: rebuilt.client });
    expect(loadSecret).toHaveBeenCalledTimes(2);
  });

  it("keeps invalidation best-effort when client destruction throws", async () => {
    const { runtime, warn } = createRuntimeHarness();
    const first = await runtime.bundle(connectionId);
    const destroyError = new Error("destroy failed");
    const destroy = vi.spyOn(first.client, "destroy").mockImplementation(() => {
      throw destroyError;
    });

    runtime.invalidate(connectionId);
    await Promise.resolve();

    expect(destroy).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledWith("Failed to destroy cached S3 client", destroyError);
  });

  it("shares one client build across concurrent cache misses", async () => {
    const { loadSecret, runtime } = createRuntimeHarness();

    const [first, second] = await Promise.all([
      runtime.bundle(connectionId),
      runtime.bundle(connectionId),
    ]);

    expect(second.client).toBe(first.client);
    expect(loadSecret).toHaveBeenCalledOnce();
  });

  it("returns fresh connection metadata without rebuilding the client", async () => {
    const { loadSecret, runtime, updateConnection } = createRuntimeHarness();
    const first = await runtime.bundle(connectionId);

    updateConnection({ status: "error", updatedAt: "2026-07-29T12:00:00.000Z" });
    const second = await runtime.bundle(connectionId);

    expect(second.client).toBe(first.client);
    expect(second.connection).not.toBe(first.connection);
    expect(second.connection).toMatchObject({
      status: "error",
      updatedAt: "2026-07-29T12:00:00.000Z",
    });
    expect(loadSecret).toHaveBeenCalledOnce();
  });
});

function createRuntimeHarness(
  connectionOverrides: Partial<ConnectionMetadata> = {},
  loadSecretImplementation?: SecretStore["loadSecret"],
): {
  loadSecret: ReturnType<typeof vi.fn<SecretStore["loadSecret"]>>;
  runtime: S3AdapterRuntime;
  updateConnection(update: Partial<ConnectionMetadata>): void;
  warn: ReturnType<typeof vi.fn<Logger["warn"]>>;
} {
  let connection = makeConnection(connectionOverrides);
  const configStore = {
    findConnection: vi.fn<ConfigStore["findConnection"]>((id) =>
      id === connectionId ? connection : undefined,
    ),
  } as unknown as ConfigStore;
  const secret: SecretPayload = {
    accessKeyId: "AKIA_TEST",
    secretAccessKey: "secret",
  };
  const loadSecret = vi.fn<SecretStore["loadSecret"]>(
    loadSecretImplementation ?? (async () => secret),
  );
  const secretStore = { loadSecret } as unknown as SecretStore;
  const warn = vi.fn<Logger["warn"]>(async () => undefined);
  const logger = {
    addDiagnostic: vi.fn<Logger["addDiagnostic"]>(),
    warn,
  } as unknown as Logger;
  const runtime = new S3AdapterRuntime(configStore, secretStore, logger);
  runtimes.push(runtime);

  return {
    loadSecret,
    runtime,
    updateConnection(update) {
      connection = { ...connection, ...update };
    },
    warn,
  };
}

function deferred<T>(): { promise: Promise<T>; resolve(value: T): void } {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

function makeConnection(overrides: Partial<ConnectionMetadata>): ConnectionMetadata {
  return {
    id: connectionId,
    displayName: "Primary",
    provider: "custom",
    endpoint: "https://s3.example.test",
    region: "us-east-1",
    addressing: "path",
    maskedAccessKeyId: "AKIA...TEST",
    skipTlsVerify: false,
    acceptedHttpWarning: true,
    acceptedTlsWarning: false,
    pinnedBuckets: [],
    bucketRegions: {},
    status: "verified",
    secretStorage: "plaintext",
    createdAt: "2026-07-29T00:00:00.000Z",
    updatedAt: "2026-07-29T00:00:00.000Z",
    ...overrides,
  };
}
