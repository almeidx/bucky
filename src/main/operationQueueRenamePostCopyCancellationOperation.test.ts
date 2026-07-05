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

describe("operationQueue rename post-copy cancellation operation", () => {
  it("does not delete the original when rename is canceled after copy finishes", async () => {
    const copyGate = deferred();
    let copySignal: AbortSignal | undefined;
    const adapter = makeAdapter({
      copyObject: vi.fn(async (input: { abortSignal?: AbortSignal }) => {
        copySignal = input.abortSignal;
        await copyGate.promise;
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

    await waitForCondition(() => Boolean(copySignal));
    queue.cancelOperation(report.id);
    expect(copySignal?.aborted).toBe(true);
    copyGate.resolve();
    await waitForReport(queue, report.id);

    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "canceled",
        canceled: 1,
      }),
    );
    expect(queue.reports[0]?.details[0]?.message).toContain("original was left untouched");
  });
});
