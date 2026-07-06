/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { IpcContext } from "./ipc.js";
import { getIpcHandler, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";

describe("IPC operation input registration", () => {
  const originalPath = process.env.PATH;

  beforeEach(() => {
    process.env.PATH = "";
    resetIpcTestHarnessMocks();
  });

  afterEach(() => {
    process.env.PATH = originalPath;
  });

  const call = async (channel: string, ...args: unknown[]) => getIpcHandler(channel)({}, ...args);

  it("normalizes operation IPC inputs before queue calls", async () => {
    const { registerIpc } = await import("./ipc.js");
    const download = { connectionId: " conn ", bucket: "bucket" };
    const deletePlan = { connectionId: "conn", bucket: "bucket", keys: ["a.txt"], prefixes: [] };
    const renamePlan = { items: [] };
    const tagEdit = { connectionId: "conn", bucket: "bucket", key: "a.txt", tags: {} };
    const metadataRewrite = {
      connectionId: "conn",
      bucket: "bucket",
      key: "a.txt",
      userMetadata: {},
    };
    const queue = {
      startDownload: vi.fn(async () => ({ id: "op_download" })),
      startUpload: vi.fn(async () => ({ id: "op_upload" })),
      startDelete: vi.fn(async () => ({ id: "op_delete" })),
      startRename: vi.fn(async () => ({ id: "op_rename" })),
      startTagEdit: vi.fn(async () => ({ id: "op_tag" })),
      startMetadataRewrite: vi.fn(async () => ({ id: "op_metadata" })),
    };
    const context = { queue } as unknown as IpcContext;

    registerIpc(context);

    await call("operation:download", download);
    await call("operation:upload", {
      connectionId: "conn",
      bucket: "bucket",
      prefix: "",
      paths: ["/tmp/upload.txt"],
      conflictPolicy: "overwrite",
    });
    await call("operation:delete", deletePlan);
    await call("operation:rename", " conn ", renamePlan);
    await call("operation:tag-edit", tagEdit);
    await call("operation:metadata-rewrite", metadataRewrite);

    expect(queue.startDownload).toHaveBeenCalledWith(download);
    expect(queue.startUpload).toHaveBeenCalledWith({
      connectionId: "conn",
      bucket: "bucket",
      prefix: "",
      paths: ["/tmp/upload.txt"],
      conflictPolicy: "overwrite",
    });
    expect(queue.startDelete).toHaveBeenCalledWith(deletePlan);
    expect(queue.startRename).toHaveBeenCalledWith("conn", renamePlan);
    expect(queue.startTagEdit).toHaveBeenCalledWith(tagEdit);
    expect(queue.startMetadataRewrite).toHaveBeenCalledWith(metadataRewrite);
  });

  it("rejects malformed operation IPC inputs before queue calls", async () => {
    const { registerIpc } = await import("./ipc.js");
    const queue = {
      startDownload: vi.fn(async () => ({ id: "op_download" })),
      startUpload: vi.fn(async () => ({ id: "op_upload" })),
      startDelete: vi.fn(async () => ({ id: "op_delete" })),
      startRename: vi.fn(async () => ({ id: "op_rename" })),
      startTagEdit: vi.fn(async () => ({ id: "op_tag" })),
      startMetadataRewrite: vi.fn(async () => ({ id: "op_metadata" })),
    };
    const context = { queue } as unknown as IpcContext;

    registerIpc(context);

    await expect(call("operation:download", undefined)).rejects.toThrow(
      "Download operation input must be an object",
    );
    await expect(call("operation:upload", undefined)).rejects.toThrow(
      "Upload operation input must be an object",
    );
    await expect(call("operation:delete", [])).rejects.toThrow(
      "Delete operation input must be an object",
    );
    await expect(call("operation:rename", "conn", null)).rejects.toThrow(
      "Rename operation input must be an object",
    );
    await expect(call("operation:rename", " ", {})).rejects.toThrow(
      "Connection id must not be empty",
    );
    await expect(call("operation:tag-edit", 42)).rejects.toThrow(
      "Tag edit operation input must be an object",
    );
    await expect(call("operation:metadata-rewrite", "bad")).rejects.toThrow(
      "Metadata rewrite operation input must be an object",
    );

    expect(queue.startDownload).not.toHaveBeenCalled();
    expect(queue.startUpload).not.toHaveBeenCalled();
    expect(queue.startDelete).not.toHaveBeenCalled();
    expect(queue.startRename).not.toHaveBeenCalled();
    expect(queue.startTagEdit).not.toHaveBeenCalled();
    expect(queue.startMetadataRewrite).not.toHaveBeenCalled();
  });
});
