/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { OperationQueue } from "./operationQueue.js";
import { makeAdapter, makeLogger, waitForReport } from "./operationQueueDeleteTestHarness.js";

describe("operationQueue delete input operation", () => {
  it("normalizes delete requests before listing or deleting", async () => {
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(async function* (
        _connectionId: ConnectionId,
        _bucket: string,
        _prefix: string,
        _options: { abortSignal?: AbortSignal },
      ) {
        yield { key: " prefix/a.txt " };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startDelete({
      connectionId: " conn ",
      bucket: " bucket ",
      keys: [" root.txt "],
      prefixes: [" prefix/ "],
    });

    await waitForReport(queue, report.id);

    expect(adapter.listObjectsRecursive).toHaveBeenCalledWith(
      "conn",
      "bucket",
      " prefix/ ",
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(adapter.deleteObjects).toHaveBeenCalledWith(
      "conn",
      "bucket",
      [" root.txt ", " prefix/a.txt "],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
  });

  it("rejects malformed delete requests before reports or provider calls", async () => {
    const adapter = makeAdapter();
    const queue = new OperationQueue(adapter, makeLogger());

    await expect(queue.startDelete(undefined)).rejects.toThrow("Delete input must be an object");

    expect(queue.reports).toHaveLength(0);
    expect(adapter.listObjectsRecursive).not.toHaveBeenCalled();
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
  });
});
