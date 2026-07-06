/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import type { IpcContext } from "./ipc.js";
import { getIpcHandler, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";

describe("IPC cancellable request registration", () => {
  const originalPath = process.env.PATH;

  beforeEach(() => {
    process.env.PATH = "";
    resetIpcTestHarnessMocks();
  });

  afterEach(() => {
    process.env.PATH = originalPath;
  });

  it("aborts tagged prefix list requests", async () => {
    const { registerIpc } = await import("./ipc.js");
    const gate = deferred<{ rows: unknown[] }>();
    let capturedSignal: AbortSignal | undefined;
    const context = {
      s3: {
        listPrefix: vi.fn((_input, options?: { abortSignal?: AbortSignal }) => {
          capturedSignal = options?.abortSignal;
          return gate.promise;
        }),
      },
    } as unknown as IpcContext;

    registerIpc(context);
    const listHandler = getIpcHandler("prefix:list");
    const cancelHandler = getIpcHandler("prefix:list:cancel");

    const pending = listHandler(
      {},
      {
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        prefix: "",
        requestId: "list-1",
      },
    );
    expect(capturedSignal?.aborted).toBe(false);

    await cancelHandler({}, "list-1");

    expect(capturedSignal?.aborted).toBe(true);
    gate.resolve({ rows: [] });
    await pending;
  });

  it("keeps newer tagged prefix list controllers when request ids overlap", async () => {
    const { registerIpc } = await import("./ipc.js");
    const firstGate = deferred<{ rows: unknown[] }>();
    const secondGate = deferred<{ rows: unknown[] }>();
    const capturedSignals: AbortSignal[] = [];
    const context = {
      s3: {
        listPrefix: vi.fn((_input, options?: { abortSignal?: AbortSignal }) => {
          if (options?.abortSignal) {
            capturedSignals.push(options.abortSignal);
          }
          return capturedSignals.length === 1 ? firstGate.promise : secondGate.promise;
        }),
      },
    } as unknown as IpcContext;

    registerIpc(context);
    const listHandler = getIpcHandler("prefix:list");
    const cancelHandler = getIpcHandler("prefix:list:cancel");

    const firstPending = listHandler(
      {},
      {
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        prefix: "",
        requestId: "list-1",
      },
    );
    const secondPending = listHandler(
      {},
      {
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        prefix: "",
        requestId: "list-1",
      },
    );

    expect(capturedSignals).toHaveLength(2);

    await cancelHandler({}, "list-1");

    expect(capturedSignals[0]?.aborted).toBe(false);
    expect(capturedSignals[1]?.aborted).toBe(true);
    firstGate.resolve({ rows: [] });
    secondGate.resolve({ rows: [] });
    await Promise.all([firstPending, secondPending]);
  });

  it("aborts tagged preview requests", async () => {
    const { registerIpc } = await import("./ipc.js");
    const gate = deferred<{ kind: "text"; title: string; bytesFetched: number }>();
    let capturedSignal: AbortSignal | undefined;
    const context = {
      s3: {
        preview: vi.fn((_request, options?: { abortSignal?: AbortSignal }) => {
          capturedSignal = options?.abortSignal;
          return gate.promise;
        }),
      },
    } as unknown as IpcContext;

    registerIpc(context);
    const previewHandler = getIpcHandler("object:preview");
    const cancelHandler = getIpcHandler("object:preview:cancel");

    const pending = previewHandler(
      {},
      {
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "manifest.json",
        requestId: "preview-1",
      },
    );
    expect(capturedSignal?.aborted).toBe(false);

    await cancelHandler({}, "preview-1");

    expect(capturedSignal?.aborted).toBe(true);
    gate.resolve({ kind: "text", title: "manifest.json", bytesFetched: 2 });
    await pending;
  });
});

function deferred<T>(): {
  promise: Promise<T>;
  resolve(value: T): void;
} {
  let resolve: ((value: T) => void) | undefined;
  const promise = new Promise<T>((innerResolve) => {
    resolve = innerResolve;
  });
  return {
    promise,
    resolve: (value) => resolve?.(value),
  };
}
