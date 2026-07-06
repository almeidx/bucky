/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import type { OperationId } from "../../shared/types.js";
import { OperationQueue } from "./operationQueue.js";
import {
  connectionId,
  makeAdapter,
  makeLogger,
  waitForReport,
} from "./operationQueueDeleteTestHarness.js";

describe("operationQueue delete retry operation", () => {
  it("retries only failed delete report items", async () => {
    let deleteCalls = 0;
    const adapter = makeAdapter({
      deleteObjects: vi.fn(async (_connectionId, _bucket, keys: string[]) => {
        deleteCalls += 1;
        return keys.map((key) =>
          key === "blocked.txt" && deleteCalls === 1
            ? {
                key,
                status: "failed" as const,
                message: "The provider denied delete.",
                error: {
                  category: "access-denied" as const,
                  title: "Permission denied",
                  message: "The provider denied delete.",
                  hint: "Check that the credentials allow s3:DeleteObject for the selected key or prefix.",
                },
              }
            : {
                key,
                status: "succeeded" as const,
                message: "Deleted current version.",
              },
        );
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startDelete({
      connectionId,
      bucket: "bucket",
      keys: ["ok.txt", "blocked.txt"],
      prefixes: [],
    });
    await waitForReport(queue, report.id);
    expect(queue.reports[0]).toEqual(expect.objectContaining({ retryable: true }));

    const retryReport = await queue.retryOperation(report.id);
    await waitForReport(queue, retryReport.id);

    expect(adapter.deleteObjects).toHaveBeenNthCalledWith(
      2,
      connectionId,
      "bucket",
      ["blocked.txt"],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        kind: "delete",
        status: "succeeded",
        succeeded: 1,
        failed: 0,
      }),
    );
    expect(queue.reports[0]).toEqual(expect.not.objectContaining({ retryable: true }));
  });

  it("rejects invalid delete operation retry requests before starting provider writes", async () => {
    const adapter = makeAdapter({
      deleteObjects: vi.fn(async (_connectionId, _bucket, keys: string[]) =>
        keys.map((key) =>
          key === "blocked.txt"
            ? {
                key,
                status: "failed" as const,
                message: "The provider denied delete.",
              }
            : {
                key,
                status: "succeeded" as const,
                message: "Deleted current version.",
              },
        ),
      ),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    await expect(queue.retryOperation("op_missing" as OperationId)).rejects.toThrow(
      "Operation report cannot be retried.",
    );

    const successReport = await queue.startDelete({
      connectionId,
      bucket: "bucket",
      keys: ["ok.txt"],
      prefixes: [],
    });
    await waitForReport(queue, successReport.id);
    await expect(queue.retryOperation(successReport.id)).rejects.toThrow(
      "Only failed operation reports can be retried.",
    );

    const failedReport = await queue.startDelete({
      connectionId,
      bucket: "bucket",
      keys: ["blocked.txt"],
      prefixes: [],
    });
    await waitForReport(queue, failedReport.id);
    const failed = queue.reports.find((item) => item.id === failedReport.id);
    expect(failed).toEqual(expect.objectContaining({ status: "failed", retryable: true }));
    const deleteCallCount = vi.mocked(adapter.deleteObjects).mock.calls.length;

    delete failed!.retryable;
    await expect(queue.retryOperation(failedReport.id)).rejects.toThrow(
      "Operation report is no longer retryable.",
    );
    expect(adapter.deleteObjects).toHaveBeenCalledTimes(deleteCallCount);
    failed!.retryable = true;

    failed!.details = failed!.details.map((detail) => ({
      ...detail,
      status: "succeeded" as const,
    }));
    failed!.failed = 0;
    failed!.succeeded = failed!.details.length;

    await expect(queue.retryOperation(failedReport.id)).rejects.toThrow(
      "Operation report has no failed items to retry.",
    );
    expect(adapter.deleteObjects).toHaveBeenCalledTimes(deleteCallCount);
  });
});
