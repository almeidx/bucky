/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import type { IpcContext } from "./ipc.js";
import { getIpcHandler, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";

describe("IPC cancellable request inputs", () => {
  const originalPath = process.env.PATH;

  beforeEach(() => {
    process.env.PATH = "";
    resetIpcTestHarnessMocks();
  });

  afterEach(() => {
    process.env.PATH = originalPath;
  });

  it("rejects malformed cancellable request ids before provider calls", async () => {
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
    const listCancelHandler = getIpcHandler("prefix:list:cancel");
    const previewHandler = getIpcHandler("object:preview");
    const previewCancelHandler = getIpcHandler("object:preview:cancel");

    await expect(
      listHandler(
        {},
        {
          connectionId: "conn" as ConnectionId,
          bucket: "bucket",
          prefix: "",
          requestId: " ",
        },
      ),
    ).rejects.toThrow("Request id must be a non-empty string");
    await expect(
      previewHandler(
        {},
        {
          connectionId: "conn" as ConnectionId,
          bucket: "bucket",
          key: "manifest.json",
          requestId: 123,
        },
      ),
    ).rejects.toThrow("Request id must be a non-empty string");
    await expect(listCancelHandler({}, "")).rejects.toThrow(
      "Request id must be a non-empty string",
    );
    await expect(previewCancelHandler({}, {})).rejects.toThrow(
      "Request id must be a non-empty string",
    );

    expect(listPrefix).not.toHaveBeenCalled();
    expect(preview).not.toHaveBeenCalled();
  });
});
