/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import type { Logger } from "../logging/logger.js";
import { OperationQueue } from "./operationQueue.js";
import {
  connectionId,
  deferred,
  makeAdapter,
  makeLogger,
  waitForCondition,
  waitForReport,
} from "./operationQueueRenameTestHarness.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

describe("operationQueue recursive rename cancellation operation", () => {
  it("stops recursive prefix rename enumeration after cancellation", async () => {
    const continueListing = deferred();
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(async function* () {
        yield { key: "old/a.txt", size: 100 };
        await continueListing.promise;
        yield { key: "old/b.txt", size: 200 };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [],
      prefixItems: [{ sourcePrefix: "old/", destinationPrefix: "new/" }],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });

    await waitForCondition(() => vi.mocked(adapter.deleteObjects).mock.calls.length === 1);
    queue.cancelOperation(report.id);
    continueListing.resolve();
    await waitForReport(queue, report.id);

    expect(adapter.copyObject).toHaveBeenCalledTimes(1);
    expect(adapter.copyObject).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceKey: "old/a.txt",
        destinationKey: "new/a.txt",
        size: 100,
      }),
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
        status: "canceled",
        succeeded: 1,
      }),
    );
    expect(queue.reports[0]?.details).toEqual([
      expect.objectContaining({
        key: "old/a.txt",
        targetKey: "new/a.txt",
        status: "succeeded",
      }),
    ]);
  });

  it("stops recursive prefix rename before listing the next prefix after cancellation", async () => {
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(async function* (_connectionId, _bucket, prefix) {
        if (prefix === "old/") {
          yield { key: "old/a.txt", size: 100 };
          return;
        }
        throw new Error("Second prefix should not be listed after cancellation.");
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    let canceled = false;
    queue.onChange(() => {
      const report = queue.reports.find((item) => item.kind === "rename");
      if (!canceled && report?.succeeded === 1) {
        canceled = true;
        queue.cancelOperation(report.id);
      }
    });

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [],
      prefixItems: [
        { sourcePrefix: "old/", destinationPrefix: "new/" },
        { sourcePrefix: "later/", destinationPrefix: "later-new/" },
      ],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });
    await waitForReport(queue, report.id);

    expect(adapter.listObjectsRecursive).toHaveBeenCalledTimes(1);
    expect(adapter.listObjectsRecursive).toHaveBeenCalledWith(
      connectionId,
      "source",
      "old/",
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(adapter.copyObject).toHaveBeenCalledTimes(1);
    expect(adapter.deleteObjects).toHaveBeenCalledTimes(1);
    expect(queue.reports.find((item) => item.id === report.id)).toEqual(
      expect.objectContaining({
        status: "canceled",
        succeeded: 1,
        failed: 0,
      }),
    );
  });

  it("reports recursive rename listing abort errors as canceled after operation cancellation", async () => {
    const continueListing = deferred();
    const warn = vi.fn(async () => undefined);
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(
        () =>
          ({
            [Symbol.asyncIterator]() {
              return this;
            },
            async next() {
              await continueListing.promise;
              throw new Error("provider observed rename abort");
            },
          }) as AsyncIterableIterator<{ key: string; size?: number }>,
      ) as unknown as S3Adapter["listObjectsRecursive"],
    });
    const queue = new OperationQueue(adapter, { warn } as unknown as Logger);

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [],
      prefixItems: [{ sourcePrefix: "old/", destinationPrefix: "new/" }],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });

    await waitForCondition(() => queue.reports[0]?.status === "running");
    queue.cancelOperation(report.id);
    continueListing.resolve();
    await waitForReport(queue, report.id);

    expect(queue.reports.find((item) => item.id === report.id)).toEqual(
      expect.objectContaining({
        status: "canceled",
        failed: 0,
        canceled: 0,
        summary: "rename canceled: 0 succeeded, 0 failed, 0 canceled, 0 skipped.",
      }),
    );
    expect(adapter.copyObject).not.toHaveBeenCalled();
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });
});
