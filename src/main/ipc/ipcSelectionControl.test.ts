/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { IpcContext } from "./ipc.js";
import { getIpcHandler, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";

describe("IPC direct browse and connection selection registration", () => {
  const originalPath = process.env.PATH;

  beforeEach(() => {
    process.env.PATH = "";
    resetIpcTestHarnessMocks();
  });

  afterEach(() => {
    process.env.PATH = originalPath;
  });

  const call = async (channel: string, ...args: unknown[]) => getIpcHandler(channel)({}, ...args);

  it("normalizes direct browse and inspector IPC scalar arguments before adapter calls", async () => {
    const { registerIpc } = await import("./ipc.js");
    const s3 = {
      rememberBucketRegion: vi.fn(async () => undefined),
      deleteBucket: vi.fn(async () => undefined),
      bucketVersioning: vi.fn(async () => "Enabled"),
      directJump: vi.fn(async () => ({ treatedAs: "prefix", rows: { rows: [] } })),
      headObject: vi.fn(async () => ({ key: " manifest.json " })),
    };
    const context = {
      s3,
      configStore: {
        snapshot: {
          schemaVersion: 1,
          connections: [],
          rowSoftCeiling: 250_000,
          alwaysAskDownloadDirectory: false,
          verboseLogging: false,
        },
      },
      stateStore: {
        snapshot: {
          schemaVersion: 1,
          tabs: [],
          layout: {
            inspectorOpen: true,
            transferDrawerOpen: true,
            diagnosticsOpen: false,
          },
          recentReports: [],
        },
      },
      queue: { transfers: [] },
      logger: { diagnostics: [] },
      capabilities: vi.fn(async () => ({
        keyringAvailable: true,
        importAwsReadable: true,
        importRcloneReadable: true,
        desktopIntegration: "electron-shell",
        warnings: [],
      })),
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;

    registerIpc(context);

    await call("bucket:remember-region", " conn ", " bucket ", " eu-west-1 ");
    await call("bucket:delete", " conn ", " bucket ");
    await call("bucket:versioning", " conn ", " bucket ");
    await call("path:jump", " conn ", " bucket ", " report.txt ");
    await call("object:head", " conn ", " bucket ", " manifest.json ", "true");

    expect(s3.rememberBucketRegion).toHaveBeenCalledWith("conn", "bucket", "eu-west-1");
    expect(s3.deleteBucket).toHaveBeenCalledWith("conn", "bucket");
    expect(s3.bucketVersioning).toHaveBeenCalledWith("conn", "bucket");
    expect(s3.directJump).toHaveBeenCalledWith("conn", "bucket", " report.txt ");
    expect(s3.headObject).toHaveBeenCalledWith("conn", "bucket", " manifest.json ", false);
    expect(context.broadcast).toHaveBeenCalledOnce();
  });

  it("rejects malformed direct browse and inspector IPC scalar arguments before adapter calls", async () => {
    const { registerIpc } = await import("./ipc.js");
    const s3 = {
      rememberBucketRegion: vi.fn(async () => undefined),
      deleteBucket: vi.fn(async () => undefined),
      bucketVersioning: vi.fn(async () => "Enabled"),
      directJump: vi.fn(async () => ({ treatedAs: "prefix", rows: { rows: [] } })),
      headObject: vi.fn(async () => ({ key: "manifest.json" })),
    };
    const context = {
      s3,
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;

    registerIpc(context);

    await expect(call("bucket:remember-region", "conn", "bucket", " ")).rejects.toThrow(
      "Region must not be empty",
    );
    await expect(call("bucket:delete", "conn", " ")).rejects.toThrow("Bucket must not be empty");
    await expect(call("bucket:versioning", "conn", " ")).rejects.toThrow(
      "Bucket must not be empty",
    );
    await expect(call("path:jump", "conn", "bucket", 123)).rejects.toThrow("Path must be a string");
    await expect(call("object:head", "conn", "bucket", 123, true)).rejects.toThrow(
      "Object key must be a string",
    );

    expect(s3.rememberBucketRegion).not.toHaveBeenCalled();
    expect(s3.deleteBucket).not.toHaveBeenCalled();
    expect(s3.bucketVersioning).not.toHaveBeenCalled();
    expect(s3.directJump).not.toHaveBeenCalled();
    expect(s3.headObject).not.toHaveBeenCalled();
    expect(context.broadcast).not.toHaveBeenCalled();
  });
});
