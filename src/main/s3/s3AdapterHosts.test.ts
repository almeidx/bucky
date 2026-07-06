import { describe, expect, it, vi } from "vitest";
import type {
  BucketSummary,
  ConnectionId,
  HeadObjectDetails,
  ListPrefixResult,
} from "../../shared/types.js";
import type { ConfigStore } from "../config/configStore.js";
import type { Logger } from "../logging/logger.js";
import {
  createConnectionStateHost,
  createObjectCopyHost,
  createPreviewOperationsHost,
  type S3AdapterHostContext,
} from "./s3AdapterHosts.js";
import type { S3ClientBundle } from "./s3ClientFactory.js";

const connectionId = "connection-1" as ConnectionId;

describe("S3 adapter host factories", () => {
  it("builds object copy hosts with shared bundle, limiter, and multipart threshold", async () => {
    const { ctx, bundle, runSdkCalls } = createContext();
    const host = createObjectCopyHost(ctx);

    await expect(host.bundle(connectionId, "example-backups")).resolves.toBe(bundle);
    await expect(host.runSdk(connectionId, async () => "copied")).resolves.toBe("copied");

    expect(host.multipartCopyThresholdBytes).toBe(42);
    expect(ctx.bundle).toHaveBeenCalledWith(connectionId, "example-backups");
    expect(runSdkCalls).toEqual([connectionId]);
  });

  it("builds preview hosts that delegate head-object lookups through the context", async () => {
    const { ctx, headObject } = createContext();
    const host = createPreviewOperationsHost(ctx);

    await expect(
      host.headObject(connectionId, "example-backups", "logs/app.log", true, {}),
    ).resolves.toEqual(headObject);

    expect(ctx.headObject).toHaveBeenCalledWith(
      connectionId,
      "example-backups",
      "logs/app.log",
      true,
      {},
    );
  });

  it("builds connection state hosts around config, logger, bundle, and list-bucket wiring", async () => {
    const { ctx, bundle } = createContext();
    const host = createConnectionStateHost(ctx);

    await expect(host.bundle(connectionId)).resolves.toBe(bundle);
    await expect(host.listBuckets(connectionId)).resolves.toEqual([bucketSummary()]);

    expect(host.configStore).toBe(ctx.configStore);
    expect(host.logger).toBe(ctx.logger);
    expect(ctx.bundle).toHaveBeenCalledWith(connectionId);
    expect(ctx.listBuckets).toHaveBeenCalledWith(connectionId);
  });
});

function createContext(): {
  bundle: S3ClientBundle;
  ctx: S3AdapterHostContext;
  headObject: HeadObjectDetails;
  runSdkCalls: ConnectionId[];
} {
  const bundle = {} as S3ClientBundle;
  const headObject = headObjectDetails();
  const runSdkCalls: ConnectionId[] = [];
  const ctx: S3AdapterHostContext = {
    configStore: {} as ConfigStore,
    logger: { addDiagnostic: vi.fn<Logger["addDiagnostic"]>() } as unknown as Logger,
    multipartCopyThresholdBytes: 42,
    bundle: vi.fn<S3AdapterHostContext["bundle"]>(async () => bundle),
    runSdk: async (callConnectionId, fn) => {
      runSdkCalls.push(callConnectionId);
      return fn();
    },
    listBuckets: vi.fn<S3AdapterHostContext["listBuckets"]>(async () => [bucketSummary()]),
    listPrefix: vi.fn<S3AdapterHostContext["listPrefix"]>(async () => listPrefixResult()),
    headObject: vi.fn<S3AdapterHostContext["headObject"]>(async () => headObject),
    bucketVersioning: vi.fn<S3AdapterHostContext["bucketVersioning"]>(async () => "Enabled"),
    getTags: vi.fn<S3AdapterHostContext["getTags"]>(async () => ({ env: "prod" })),
  };
  return {
    bundle,
    ctx,
    headObject,
    runSdkCalls,
  };
}

function bucketSummary(): BucketSummary {
  return {
    name: "example-backups",
    status: "verified",
    manuallyPinned: false,
  };
}

function listPrefixResult(): ListPrefixResult {
  return {
    bucket: "example-backups",
    prefix: "logs/",
    rows: [],
    isTruncated: false,
    loadedCount: 0,
    statusMessage: "Loaded.",
  };
}

function headObjectDetails(): HeadObjectDetails {
  return {
    bucket: "example-backups",
    key: "logs/app.log",
    escapedKey: "logs/app.log",
    s3Uri: "s3://example-backups/logs/app.log",
    metadata: {},
  };
}
