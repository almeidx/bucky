/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import { OperationQueue } from "./operationQueue.js";
import {
  connectionId,
  makeAdapter,
  makeLogger,
  waitForReport,
} from "./operationQueueRenameTestHarness.js";

describe("operationQueue rename early cancellation operation", () => {
  it("cancels rename from running notification before destination checks", async () => {
    const adapter = makeAdapter({
      headObject: vi.fn(async () => {
        throw new Error("Destination check should not start after cancellation.");
      }),
      copyObject: vi.fn(async () => {
        throw new Error("Copy should not start after cancellation.");
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    let canceled = false;
    queue.onChange(() => {
      const report = queue.reports.find((item) => item.kind === "rename");
      if (!canceled && report?.status === "running") {
        canceled = true;
        queue.cancelOperation(report.id);
      }
    });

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
    await waitForReport(queue, report.id);

    expect(adapter.headObject).not.toHaveBeenCalled();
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
