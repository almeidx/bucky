import { describe, expect, it, vi } from "vitest";
import type {
  BucketSummary,
  ConnectionId,
  HeadObjectDetails,
  ListPrefixInput,
  ListPrefixResult,
} from "../../shared/types.js";
import type { ConfigStore } from "../config/configStore.js";
import type { Logger } from "../logging/logger.js";
import { createConnectionStateHost } from "./s3AdapterConnectionHost.js";
import { type S3AdapterHostContext } from "./s3AdapterHostContext.js";
import { createObjectCopyHost, createPreviewOperationsHost } from "./s3AdapterObjectHosts.js";
import {
  S3AdapterRuntimeHosts,
  type S3AdapterFacadeBoundary,
  type S3AdapterRuntimeHostsOptions,
} from "./s3AdapterRuntimeHosts.js";
import type { S3ClientBundle } from "./s3ClientFactory.js";

const connectionId = "connection-1" as ConnectionId;

describe("S3AdapterRuntimeHosts", () => {
  it("wires shared bundle, SDK limiter, and diagnostics into bucket operation hosts", async () => {
    const { hosts, options, bundle, runSdkCalls } = createHostHarness();
    const bucketHost = hosts.bucketOperationsHost(createFacade());
    const diagnostic = { operation: "list-buckets", message: "Listed buckets." };

    await expect(bucketHost.bundle(connectionId, "example-backups")).resolves.toBe(bundle);
    await expect(bucketHost.runSdk(connectionId, async () => "limited")).resolves.toBe("limited");
    bucketHost.addDiagnostic(diagnostic);

    expect(options.bundle).toHaveBeenCalledWith(connectionId, "example-backups");
    expect(runSdkCalls).toEqual([connectionId]);
    expect(options.logger.addDiagnostic).toHaveBeenCalledWith(diagnostic);
  });

  it("forwards read-host callbacks through the facade boundary", async () => {
    const { hosts } = createHostHarness();
    const facade = createFacade();
    const listInput: ListPrefixInput = {
      connectionId,
      bucket: "example-backups",
      prefix: "logs/",
    };

    const headHost = hosts.headObjectHost(facade);
    const directJumpHost = hosts.directJumpHost(facade);

    await expect(headHost.bucketVersioning(connectionId, "example-backups", {})).resolves.toBe(
      "Enabled",
    );
    await expect(
      headHost.getTags(connectionId, "example-backups", "logs/app.log", {}),
    ).resolves.toEqual({ env: "prod" });
    await expect(directJumpHost.listPrefix(listInput, {})).resolves.toEqual(listPrefixResult());
    await expect(
      directJumpHost.headObject(connectionId, "example-backups", "logs/app.log", true, {}),
    ).resolves.toEqual(headObjectDetails());

    expect(facade.bucketVersioning).toHaveBeenCalledWith(connectionId, "example-backups", {});
    expect(facade.getTags).toHaveBeenCalledWith(
      connectionId,
      "example-backups",
      "logs/app.log",
      {},
    );
    expect(facade.listPrefix).toHaveBeenCalledWith(listInput, {});
    expect(facade.headObject).toHaveBeenCalledWith(
      connectionId,
      "example-backups",
      "logs/app.log",
      true,
      {},
    );
  });

  it("wires connection-state hosts to config, bundle, and list-bucket callbacks", async () => {
    const { hosts, options, bundle } = createHostHarness();
    const facade = createFacade();
    const connectionHost = hosts.connectionStateHost(facade);

    await expect(connectionHost.bundle(connectionId)).resolves.toBe(bundle);
    await expect(connectionHost.listBuckets(connectionId)).resolves.toEqual([bucketSummary()]);

    expect(connectionHost.configStore).toBe(options.configStore);
    expect(connectionHost.logger).toBe(options.logger);
    expect(options.bundle).toHaveBeenCalledWith(connectionId, undefined);
    expect(facade.listBuckets).toHaveBeenCalledWith(connectionId);
  });
});

describe("S3 adapter host factories", () => {
  it("builds object copy hosts with shared bundle, limiter, and multipart threshold", async () => {
    const { ctx, bundle, runSdkCalls } = createHostContext();
    const host = createObjectCopyHost(ctx);

    await expect(host.bundle(connectionId, "example-backups")).resolves.toBe(bundle);
    await expect(host.runSdk(connectionId, async () => "copied")).resolves.toBe("copied");

    expect(host.multipartCopyThresholdBytes).toBe(42);
    expect(ctx.bundle).toHaveBeenCalledWith(connectionId, "example-backups");
    expect(runSdkCalls).toEqual([connectionId]);
  });

  it("builds preview hosts that delegate head-object lookups through the context", async () => {
    const { ctx } = createHostContext();
    const host = createPreviewOperationsHost(ctx);

    await expect(
      host.headObject(connectionId, "example-backups", "logs/app.log", true, {}),
    ).resolves.toEqual(headObjectDetails());

    expect(ctx.headObject).toHaveBeenCalledWith(
      connectionId,
      "example-backups",
      "logs/app.log",
      true,
      {},
    );
  });

  it("builds connection state hosts around config, logger, bundle, and list-bucket wiring", async () => {
    const { ctx, bundle } = createHostContext();
    const host = createConnectionStateHost(ctx);

    await expect(host.bundle(connectionId)).resolves.toBe(bundle);
    await expect(host.listBuckets(connectionId)).resolves.toEqual([bucketSummary()]);

    expect(host.configStore).toBe(ctx.configStore);
    expect(host.logger).toBe(ctx.logger);
    expect(ctx.bundle).toHaveBeenCalledWith(connectionId);
    expect(ctx.listBuckets).toHaveBeenCalledWith(connectionId);
  });
});

function createHostHarness(): {
  bundle: S3ClientBundle;
  hosts: S3AdapterRuntimeHosts;
  options: S3AdapterRuntimeHostsOptions;
  runSdkCalls: ConnectionId[];
} {
  const bundle = {} as S3ClientBundle;
  const runSdkCalls: ConnectionId[] = [];
  const options: S3AdapterRuntimeHostsOptions = {
    configStore: {} as ConfigStore,
    logger: { addDiagnostic: vi.fn<Logger["addDiagnostic"]>() } as unknown as Logger,
    multipartCopyThresholdBytes: 10,
    bundle: vi.fn<S3AdapterRuntimeHostsOptions["bundle"]>(async () => bundle),
    runSdk: async (callConnectionId, fn) => {
      runSdkCalls.push(callConnectionId);
      return fn();
    },
  };
  return {
    bundle,
    hosts: new S3AdapterRuntimeHosts(options),
    options,
    runSdkCalls,
  };
}

function createHostContext(): {
  bundle: S3ClientBundle;
  ctx: S3AdapterHostContext;
  runSdkCalls: ConnectionId[];
} {
  const bundle = {} as S3ClientBundle;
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
    headObject: vi.fn<S3AdapterHostContext["headObject"]>(async () => headObjectDetails()),
    bucketVersioning: vi.fn<S3AdapterHostContext["bucketVersioning"]>(async () => "Enabled"),
    getTags: vi.fn<S3AdapterHostContext["getTags"]>(async () => ({ env: "prod" })),
  };
  return { bundle, ctx, runSdkCalls };
}

function createFacade(): S3AdapterFacadeBoundary {
  return {
    listBuckets: vi.fn<S3AdapterFacadeBoundary["listBuckets"]>(async () => [bucketSummary()]),
    listPrefix: vi.fn<S3AdapterFacadeBoundary["listPrefix"]>(async () => listPrefixResult()),
    headObject: vi.fn<S3AdapterFacadeBoundary["headObject"]>(async () => headObjectDetails()),
    bucketVersioning: vi.fn<S3AdapterFacadeBoundary["bucketVersioning"]>(async () => "Enabled"),
    getTags: vi.fn<S3AdapterFacadeBoundary["getTags"]>(async () => ({ env: "prod" })),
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
