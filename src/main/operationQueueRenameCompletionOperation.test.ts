/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import { OperationQueue } from "./operationQueue.js";
import {
  connectionId,
  makeAdapter,
  makeLogger,
  waitForReport,
} from "./operationQueueRenameTestHarness.js";

describe("operationQueue rename completion operation", () => {
  it("reports precondition rename failures without deleting the original", async () => {
    const adapter = makeAdapter({
      copyObject: vi.fn(async () => {
        throw {
          name: "PreconditionFailed",
          message: "Object changed while copy preconditions were checked.",
          $metadata: { httpStatusCode: 412, requestId: "REQ-PRECONDITION" },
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

    await waitForReport(queue, report.id);

    expect(adapter.copyObject).toHaveBeenCalled();
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "failed",
        succeeded: 0,
        failed: 1,
      }),
    );
    expect(queue.reports[0]?.details[0]).toEqual(
      expect.objectContaining({
        key: "old/a.txt",
        targetKey: "new/a.txt",
        status: "failed",
        error: expect.objectContaining({
          category: "precondition-failed",
          providerRequestId: "REQ-PRECONDITION",
          hint: expect.stringContaining("original untouched"),
        }),
      }),
    );
  });
});
