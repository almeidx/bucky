/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import { OperationQueue } from "./operationQueue.js";
import {
  connectionId,
  makeAdapter,
  makeLogger,
  waitForReport,
} from "./operationQueueRenameTestHarness.js";

describe("operationQueue rename original-delete operation", () => {
  it("reports rename failures when destination copy succeeds but original delete fails", async () => {
    const adapter = makeAdapter({
      deleteObjects: vi.fn(async (_connectionId, _bucket, keys: string[]) =>
        keys.map((key) => ({
          key,
          status: "failed" as const,
          message: "The provider denied delete.",
          error: {
            category: "access-denied" as const,
            title: "Permission denied",
            message: "The provider denied delete.",
            hint: "Check that the credentials allow s3:DeleteObject for the selected key or prefix.",
          },
        })),
      ),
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
        message: expect.stringContaining("original delete failed"),
        error: expect.objectContaining({ category: "access-denied" }),
      }),
    );
  });

  it("retries rename items whose original delete threw after copy", async () => {
    let firstDeleteFailure = true;
    const adapter = makeAdapter({
      deleteObjects: vi.fn(async () => {
        if (firstDeleteFailure) {
          firstDeleteFailure = false;
          throw {
            name: "AccessDenied",
            message: "The provider denied delete.",
            $metadata: { httpStatusCode: 403, requestId: "REQ-DELETE" },
          };
        }
        return [];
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

    const failedReport = queue.reports.find((item) => item.id === report.id);
    expect(failedReport).toEqual(
      expect.objectContaining({
        status: "failed",
        retryable: true,
        failed: 1,
      }),
    );
    expect(failedReport?.details[0]).toEqual(
      expect.objectContaining({
        key: "old/a.txt",
        targetKey: "new/a.txt",
        status: "failed",
        message: expect.stringContaining(
          "Copied destination, but original delete failed: The provider denied delete original after rename.",
        ),
        error: expect.objectContaining({
          category: "access-denied",
          providerRequestId: "REQ-DELETE",
        }),
      }),
    );

    const retryReport = await queue.retryOperation(report.id);
    await waitForReport(queue, retryReport.id);

    expect(adapter.copyObject).toHaveBeenCalledTimes(2);
    expect(adapter.deleteObjects).toHaveBeenCalledTimes(2);
    expect(queue.reports.find((item) => item.id === retryReport.id)).toEqual(
      expect.objectContaining({
        kind: "rename",
        status: "succeeded",
        succeeded: 1,
        failed: 0,
      }),
    );
  });
});
