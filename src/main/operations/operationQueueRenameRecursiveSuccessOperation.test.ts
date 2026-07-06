/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { OperationQueue } from "./operationQueue.js";
import {
  connectionId,
  makeAdapter,
  makeLogger,
  waitForReport,
} from "./operationQueueRenameTestHarness.js";

describe("operationQueue recursive rename success operation", () => {
  it("moves recursive prefix objects by replacing the source prefix", async () => {
    const listObjectsRecursive = vi.fn(async function* (
      _connectionId: ConnectionId,
      _bucket: string,
      _prefix: string,
      _options: { abortSignal?: AbortSignal },
    ) {
      yield { key: "old/a.txt", size: 100 };
      yield { key: "old/nested/b.txt", size: 200 };
    });
    const adapter = makeAdapter({ listObjectsRecursive });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "cancel",
      items: [],
      prefixItems: [{ sourcePrefix: "old/", destinationPrefix: "new/" }],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });
    await waitForReport(queue, report.id);

    expect(listObjectsRecursive).toHaveBeenCalledWith(
      connectionId,
      "source",
      "old/",
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(adapter.copyObject).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        sourceKey: "old/a.txt",
        destinationKey: "new/a.txt",
        size: 100,
      }),
    );
    expect(adapter.copyObject).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        sourceKey: "old/nested/b.txt",
        destinationKey: "new/nested/b.txt",
        size: 200,
      }),
    );
    expect(adapter.deleteObjects).toHaveBeenNthCalledWith(
      1,
      connectionId,
      "source",
      ["old/a.txt"],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(adapter.deleteObjects).toHaveBeenNthCalledWith(
      2,
      connectionId,
      "source",
      ["old/nested/b.txt"],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(vi.mocked(adapter.copyObject).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(adapter.deleteObjects).mock.invocationCallOrder[0] ?? 0,
    );
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "succeeded",
        succeeded: 2,
      }),
    );
    expect(queue.reports[0]?.details).toEqual([
      expect.objectContaining({ key: "old/a.txt", targetKey: "new/a.txt" }),
      expect.objectContaining({ key: "old/nested/b.txt", targetKey: "new/nested/b.txt" }),
    ]);
  });

  it("copies recursive prefix objects without deleting originals", async () => {
    const listObjectsRecursive = vi.fn(async function* () {
      yield { key: "old/a.txt", size: 100 };
      yield { key: "old/nested/b.txt", size: 200 };
    });
    const adapter = makeAdapter({ listObjectsRecursive });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      operation: "copy",
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [],
      prefixItems: [{ sourcePrefix: "old/", destinationPrefix: "new/" }],
      requiresMultipartCopy: false,
      warning: "copy without delete",
    });

    await waitForReport(queue, report.id);

    expect(adapter.copyObject).toHaveBeenCalledTimes(2);
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports.find((item) => item.id === report.id)).toEqual(
      expect.objectContaining({
        kind: "copy",
        succeeded: 2,
        failed: 0,
      }),
    );
  });
});
