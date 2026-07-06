/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_PRESIGN_SECONDS, MAX_SIGV4_PRESIGN_SECONDS } from "../../shared/constants.js";
import type { PresignRequest } from "../../shared/types.js";
import type { IpcContext } from "./ipc.js";
import { electronMock, getIpcHandler, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";

describe("IPC presign registration", () => {
  const originalPath = process.env.PATH;

  beforeEach(() => {
    process.env.PATH = "";
    resetIpcTestHarnessMocks();
  });

  afterEach(() => {
    process.env.PATH = originalPath;
  });

  it("generates presigned URLs without implicitly copying them to the clipboard", async () => {
    const { registerIpc } = await import("./ipc.js");
    const presign = vi.fn(async () => ({
      url: "https://signed.example.test",
      expiresInSeconds: 900,
      warnings: [],
    }));
    const context = {
      s3: { presign },
    } as unknown as IpcContext;
    const request: PresignRequest = {
      connectionId: "conn" as PresignRequest["connectionId"],
      bucket: "bucket",
      key: "manifest.json",
      expiresInSeconds: 900,
    };

    registerIpc(context);
    const handler = getIpcHandler("object:presign");
    const result = await handler({}, request);

    expect(result).toEqual({
      url: "https://signed.example.test",
      expiresInSeconds: 900,
      warnings: [],
    });
    expect(presign).toHaveBeenCalledWith(request);
    expect(electronMock.clipboard.writeText).not.toHaveBeenCalled();
  });

  it("normalizes presign IPC requests before adapter signing", async () => {
    const { registerIpc } = await import("./ipc.js");
    const presign = vi.fn(async () => ({
      url: "https://signed.example.test",
      expiresInSeconds: 900,
      warnings: [],
    }));
    const context = {
      s3: { presign },
    } as unknown as IpcContext;

    registerIpc(context);
    const handler = getIpcHandler("object:presign");

    await handler(
      {},
      {
        connectionId: " conn ",
        bucket: " bucket ",
        key: " manifest.json ",
        expiresInSeconds: "900",
        filename: 123,
      },
    );
    await handler(
      {},
      {
        connectionId: " conn ",
        bucket: " bucket ",
        key: " manifest.json ",
        expiresInSeconds: 900,
        filename: 'report "final".json',
      },
    );
    await handler(
      {},
      {
        connectionId: " conn ",
        bucket: " bucket ",
        key: "manifest.json",
        expiresInSeconds: MAX_SIGV4_PRESIGN_SECONDS + 120,
      },
    );
    await handler(
      {},
      {
        connectionId: " conn ",
        bucket: " bucket ",
        key: "manifest.json",
        expiresInSeconds: Number.NaN,
      },
    );

    expect(presign).toHaveBeenNthCalledWith(1, {
      connectionId: "conn",
      bucket: "bucket",
      key: " manifest.json ",
      expiresInSeconds: 900,
    });
    expect(presign).toHaveBeenNthCalledWith(2, {
      connectionId: "conn",
      bucket: "bucket",
      key: " manifest.json ",
      expiresInSeconds: 900,
      filename: 'report "final".json',
    });
    expect(presign).toHaveBeenNthCalledWith(3, {
      connectionId: "conn",
      bucket: "bucket",
      key: "manifest.json",
      expiresInSeconds: MAX_SIGV4_PRESIGN_SECONDS,
    });
    expect(presign).toHaveBeenNthCalledWith(4, {
      connectionId: "conn",
      bucket: "bucket",
      key: "manifest.json",
      expiresInSeconds: DEFAULT_PRESIGN_SECONDS,
    });
  });

  it("rejects malformed presign IPC requests before adapter signing", async () => {
    const { registerIpc } = await import("./ipc.js");
    const presign = vi.fn(async () => ({
      url: "https://signed.example.test",
      expiresInSeconds: 900,
      warnings: [],
    }));
    const context = {
      s3: { presign },
    } as unknown as IpcContext;

    registerIpc(context);
    const handler = getIpcHandler("object:presign");

    await expect(handler({}, undefined)).rejects.toThrow("Presign request input must be an object");
    await expect(
      handler(
        {},
        {
          connectionId: "conn",
          bucket: " ",
          key: "manifest.json",
          expiresInSeconds: 900,
        },
      ),
    ).rejects.toThrow("Bucket must not be empty");
    await expect(
      handler(
        {},
        {
          connectionId: "conn",
          bucket: "bucket",
          key: 123,
          expiresInSeconds: 900,
        },
      ),
    ).rejects.toThrow("Object key must be a string");

    expect(presign).not.toHaveBeenCalled();
  });
});
