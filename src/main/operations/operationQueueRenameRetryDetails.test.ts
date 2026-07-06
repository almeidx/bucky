/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import { OperationQueue } from "./operationQueue.js";
import {
  connectionId,
  makeAdapter,
  makeLogger,
  waitForReport,
} from "./operationQueueRenameTestHarness.js";

describe("operationQueue rename retry details", () => {
  it("falls back to the plan operation when retrying stale rename details", async () => {
    let firstSourceFailure = true;
    const adapter = makeAdapter({
      copyObject: vi.fn(async (input: { sourceKey: string }) => {
        if (input.sourceKey === "old/stale.txt" && firstSourceFailure) {
          firstSourceFailure = false;
          throw {
            name: "AccessDenied",
            message: "Access denied",
            $metadata: { httpStatusCode: 403 },
          };
        }
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      operation: "move",
      items: [
        {
          sourceKey: "old/stale.txt",
          destinationKey: "new/stale.txt",
          deleteOriginalAfterCopy: true,
        },
      ],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });
    await waitForReport(queue, report.id);
    const failed = queue.reports.find((item) => item.id === report.id);
    expect(failed).toEqual(expect.objectContaining({ status: "failed", retryable: true }));

    failed!.details[0] = {
      ...failed!.details[0]!,
      targetKey: "new/stale-retry.txt",
    };
    const retryReport = await queue.retryOperation(report.id);
    await waitForReport(queue, retryReport.id);

    expect(adapter.copyObject).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        sourceKey: "old/stale.txt",
        destinationKey: "new/stale-retry.txt",
      }),
    );
    expect(adapter.deleteObjects).toHaveBeenLastCalledWith(
      connectionId,
      "source",
      ["old/stale.txt"],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
  });

  it("rejects failed rename retry details without target keys before starting provider writes", async () => {
    const adapter = makeAdapter({
      copyObject: vi.fn(async (input: { sourceKey: string }) => {
        if (input.sourceKey === "old/a.txt") {
          throw {
            name: "AccessDenied",
            message: "Access denied",
            $metadata: { httpStatusCode: 403 },
          };
        }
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
      prefixItems: [],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });
    await waitForReport(queue, report.id);
    const failed = queue.reports.find((item) => item.id === report.id);
    expect(failed).toEqual(expect.objectContaining({ status: "failed", retryable: true }));
    const copyCallCount = vi.mocked(adapter.copyObject).mock.calls.length;

    delete failed!.details[0]!.targetKey;

    await expect(queue.retryOperation(report.id)).rejects.toThrow(
      "Rename report has no failed object moves to retry.",
    );
    expect(adapter.copyObject).toHaveBeenCalledTimes(copyCallCount);
  });
});
