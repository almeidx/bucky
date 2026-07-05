/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import { OperationQueue } from "./operationQueue.js";
import {
  connectionId,
  deferred,
  makeAdapter,
  makeLogger,
  waitForCondition,
  waitForReport,
} from "./operationQueueRenameTestHarness.js";

describe("operationQueue rename cancellation operation", () => {
  it("cancels rename while waiting for a destination conflict check", async () => {
    const destinationCheckGate = deferred();
    let headSignal: AbortSignal | undefined;
    const adapter = makeAdapter({
      headObject: vi.fn(async (_connectionId, _bucket, _key, _includeTags, options) => {
        headSignal = options?.abortSignal;
        await destinationCheckGate.promise;
        if (headSignal?.aborted) {
          throw new DOMException("The operation was aborted.", "AbortError");
        }
        return {
          bucket: "dest",
          key: "new/a.txt",
          escapedKey: "new/a.txt",
          s3Uri: "s3://dest/new/a.txt",
          metadata: {},
        };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [
        {
          sourceKey: "old/a.txt",
          destinationKey: "new/a.txt",
          deleteOriginalAfterCopy: true,
        },
      ],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });

    await waitForCondition(() => Boolean(headSignal));
    queue.cancelOperation(report.id);
    expect(headSignal?.aborted).toBe(true);
    destinationCheckGate.resolve();
    await waitForReport(queue, report.id);

    expect(adapter.copyObject).not.toHaveBeenCalled();
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "canceled",
        canceled: 1,
      }),
    );
    expect(queue.reports[0]?.details[0]).toEqual(
      expect.objectContaining({
        key: "old/a.txt",
        targetKey: "new/a.txt",
        status: "canceled",
        message: "Canceled before destination conflict check finished.",
      }),
    );
  });

  it("cancels rename after destination check before copy starts", async () => {
    const destinationCheckGate = deferred();
    let headSignal: AbortSignal | undefined;
    const adapter = makeAdapter({
      headObject: vi.fn(async (_connectionId, _bucket, _key, _includeTags, options) => {
        headSignal = options?.abortSignal;
        await destinationCheckGate.promise;
        throw {
          name: "NoSuchKey",
          message: "missing",
          $metadata: { httpStatusCode: 404 },
        };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [
        {
          sourceKey: "old/a.txt",
          destinationKey: "new/a.txt",
          deleteOriginalAfterCopy: true,
        },
      ],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });

    await waitForCondition(() => Boolean(headSignal));
    queue.cancelOperation(report.id);
    expect(headSignal?.aborted).toBe(true);
    destinationCheckGate.resolve();
    await waitForReport(queue, report.id);

    expect(adapter.headObject).toHaveBeenCalledWith(
      connectionId,
      "dest",
      "new/a.txt",
      false,
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(adapter.copyObject).not.toHaveBeenCalled();
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "canceled",
        succeeded: 0,
        failed: 0,
        canceled: 0,
      }),
    );
    expect(queue.reports[0]?.details).toEqual([]);
  });
});
