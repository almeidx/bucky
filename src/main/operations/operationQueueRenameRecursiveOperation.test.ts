/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import { OperationQueue } from "./operationQueue.js";
import {
  connectionId,
  makeAdapter,
  makeLogger,
  waitForReport,
} from "./operationQueueRenameTestHarness.js";

describe("operationQueue recursive rename operation", () => {
  it("stops recursive prefix rename when the remote destination cancel policy trips", async () => {
    let yielded = 0;
    const listObjectsRecursive = vi.fn(async function* () {
      yielded += 1;
      yield { key: "old/a.txt", size: 100 };
      yielded += 1;
      yield { key: "old/b.txt", size: 200 };
    });
    const adapter = makeAdapter({
      listObjectsRecursive,
      headObject: vi.fn(async () => ({
        bucket: "dest",
        key: "new/a.txt",
        escapedKey: "new/a.txt",
        s3Uri: "s3://dest/new/a.txt",
        metadata: {},
      })),
    });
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

    expect(yielded).toBe(1);
    expect(adapter.copyObject).not.toHaveBeenCalled();
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "canceled",
        canceled: 1,
      }),
    );
    expect(queue.reports[0]?.details).toEqual([
      expect.objectContaining({
        key: "old/a.txt",
        targetKey: "new/a.txt",
        status: "canceled",
        message: "Destination already exists; move canceled before copy.",
      }),
    ]);
  });

  it("skips recursive prefix rename objects outside the requested source prefix", async () => {
    const listObjectsRecursive = vi.fn(async function* () {
      yield { key: "old/a.txt", size: 100 };
      yield { key: "outside/b.txt", size: 200 };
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

    expect(adapter.copyObject).toHaveBeenCalledTimes(1);
    expect(adapter.copyObject).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceKey: "old/a.txt",
        destinationKey: "new/a.txt",
        size: 100,
      }),
    );
    expect(adapter.copyObject).not.toHaveBeenCalledWith(
      expect.objectContaining({ sourceKey: "outside/b.txt" }),
    );
    expect(adapter.deleteObjects).toHaveBeenCalledTimes(1);
    expect(adapter.deleteObjects).toHaveBeenCalledWith(
      connectionId,
      "source",
      ["old/a.txt"],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "succeeded",
        succeeded: 1,
        failed: 0,
      }),
    );
    expect(queue.reports[0]?.details).toEqual([
      expect.objectContaining({
        key: "old/a.txt",
        targetKey: "new/a.txt",
        status: "succeeded",
      }),
      expect.objectContaining({
        key: "outside/b.txt",
        status: "skipped",
        message: "Skipped object outside the requested source prefix; original was left untouched.",
      }),
    ]);
    expect(queue.reports[0]?.summary).toContain("1 skipped");
  });
});
