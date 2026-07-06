/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { IpcContext } from "./ipc.js";
import { getIpcHandler, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";

describe("IPC presign and browse registration", () => {
  const originalPath = process.env.PATH;

  beforeEach(() => {
    process.env.PATH = "";
    resetIpcTestHarnessMocks();
  });

  afterEach(() => {
    process.env.PATH = originalPath;
  });

  it("normalizes browse and preview IPC requests before adapter calls", async () => {
    const { registerIpc } = await import("./ipc.js");
    const listPrefix = vi.fn(async () => ({ rows: [] }));
    const preview = vi.fn(async () => ({
      kind: "text" as const,
      title: " manifest.json ",
      bytesFetched: 2,
    }));
    const context = {
      s3: {
        listPrefix,
        preview,
      },
    } as unknown as IpcContext;

    registerIpc(context);
    const listHandler = getIpcHandler("prefix:list");
    const previewHandler = getIpcHandler("object:preview");

    await listHandler(
      {},
      {
        connectionId: " conn ",
        bucket: " bucket ",
        prefix: " logs/ ",
        continuationToken: " token ",
        requestId: " list-1 ",
      },
    );
    await listHandler(
      {},
      {
        connectionId: " conn ",
        bucket: " bucket ",
        prefix: " logs/ ",
      },
    );
    await previewHandler(
      {},
      {
        connectionId: " conn ",
        bucket: " bucket ",
        key: " manifest.json ",
        requestId: " preview-1 ",
      },
    );

    expect(listPrefix).toHaveBeenNthCalledWith(
      1,
      {
        connectionId: "conn",
        bucket: "bucket",
        prefix: " logs/ ",
        continuationToken: "token",
        requestId: "list-1",
      },
      { abortSignal: expect.any(AbortSignal) },
    );
    expect(listPrefix).toHaveBeenNthCalledWith(
      2,
      {
        connectionId: "conn",
        bucket: "bucket",
        prefix: " logs/ ",
      },
      { abortSignal: undefined },
    );
    expect(preview).toHaveBeenCalledWith(
      {
        connectionId: "conn",
        bucket: "bucket",
        key: " manifest.json ",
        requestId: "preview-1",
      },
      { abortSignal: expect.any(AbortSignal) },
    );
  });

  it("rejects malformed browse and preview IPC requests before adapter calls", async () => {
    const { registerIpc } = await import("./ipc.js");
    const listPrefix = vi.fn(async () => ({ rows: [] }));
    const preview = vi.fn(async () => ({
      kind: "text" as const,
      title: "manifest.json",
      bytesFetched: 2,
    }));
    const context = {
      s3: {
        listPrefix,
        preview,
      },
    } as unknown as IpcContext;

    registerIpc(context);
    const listHandler = getIpcHandler("prefix:list");
    const previewHandler = getIpcHandler("object:preview");

    await expect(listHandler({}, undefined)).rejects.toThrow("Prefix list input must be an object");
    await expect(
      listHandler(
        {},
        {
          connectionId: "conn",
          bucket: "bucket",
          prefix: 123,
        },
      ),
    ).rejects.toThrow("Prefix must be a string");
    await expect(
      listHandler(
        {},
        {
          connectionId: "conn",
          bucket: "bucket",
          prefix: "",
          continuationToken: " ",
        },
      ),
    ).rejects.toThrow("Continuation token must be a non-empty string");
    await expect(
      listHandler(
        {},
        {
          connectionId: "conn",
          bucket: "bucket",
          prefix: "",
          continuationToken: 123,
        },
      ),
    ).rejects.toThrow("Continuation token must be a non-empty string");
    await expect(previewHandler({}, undefined)).rejects.toThrow(
      "Preview request input must be an object",
    );
    await expect(
      previewHandler(
        {},
        {
          connectionId: "conn",
          bucket: "bucket",
          key: 123,
        },
      ),
    ).rejects.toThrow("Object key must be a string");

    expect(listPrefix).not.toHaveBeenCalled();
    expect(preview).not.toHaveBeenCalled();
  });
});
