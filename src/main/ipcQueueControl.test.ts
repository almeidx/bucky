/* oxlint-disable vitest/require-mock-type-parameters */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { IpcContext } from "./ipc.js";
import { getIpcHandler, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";

describe("IPC queue control registration", () => {
  beforeEach(() => {
    resetIpcTestHarnessMocks();
  });

  const call = async (channel: string, ...args: unknown[]) => getIpcHandler(channel)({}, ...args);

  it("normalizes queue control IPC ids before queue calls", async () => {
    const { registerIpc } = await import("./ipc.js");
    const queue = {
      cancelTransfer: vi.fn(),
      retryTransfer: vi.fn(async () => ({ id: "op_retry" })),
      cancelOperation: vi.fn(),
      retryOperation: vi.fn(async () => ({ id: "op_retry_operation" })),
    };
    const context = {
      queue,
    } as unknown as IpcContext;

    registerIpc(context);

    await call("transfer:cancel", " transfer-1 ");
    await call("transfer:retry", " transfer-2 ");
    await call("operation:cancel", " operation-1 ");
    await call("operation:retry", " operation-2 ");

    expect(queue.cancelTransfer).toHaveBeenCalledWith("transfer-1");
    expect(queue.retryTransfer).toHaveBeenCalledWith("transfer-2");
    expect(queue.cancelOperation).toHaveBeenCalledWith("operation-1");
    expect(queue.retryOperation).toHaveBeenCalledWith("operation-2");
  });

  it("rejects malformed queue control IPC ids before queue calls", async () => {
    const { registerIpc } = await import("./ipc.js");
    const queue = {
      cancelTransfer: vi.fn(),
      retryTransfer: vi.fn(async () => ({ id: "op_retry" })),
      cancelOperation: vi.fn(),
      retryOperation: vi.fn(async () => ({ id: "op_retry_operation" })),
    };
    const context = {
      queue,
    } as unknown as IpcContext;

    registerIpc(context);

    await expect(call("transfer:cancel", " ")).rejects.toThrow(
      "Transfer id must be a non-empty string",
    );
    await expect(call("transfer:retry", 123)).rejects.toThrow(
      "Transfer id must be a non-empty string",
    );
    await expect(call("operation:cancel", {})).rejects.toThrow(
      "Operation id must be a non-empty string",
    );
    await expect(call("operation:retry", [])).rejects.toThrow(
      "Operation id must be a non-empty string",
    );

    expect(queue.cancelTransfer).not.toHaveBeenCalled();
    expect(queue.retryTransfer).not.toHaveBeenCalled();
    expect(queue.cancelOperation).not.toHaveBeenCalled();
    expect(queue.retryOperation).not.toHaveBeenCalled();
  });
});
