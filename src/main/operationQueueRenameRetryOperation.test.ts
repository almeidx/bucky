/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import { OperationQueue } from "./operationQueue.js";
import {
  connectionId,
  makeAdapter,
  makeLogger,
  waitForReport,
} from "./operationQueueRenameTestHarness.js";

describe("operationQueue rename retry operation", () => {
  it("retries only failed rename report items as concrete move items", async () => {
    let firstSourceFailure = true;
    const adapter = makeAdapter({
      copyObject: vi.fn(async (input: { sourceKey: string }) => {
        if (input.sourceKey === "old/a.txt" && firstSourceFailure) {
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
      items: [
        {
          sourceKey: "old/a.txt",
          destinationKey: "new/a.txt",
          size: 6 * 1024 * 1024 * 1024,
          deleteOriginalAfterCopy: true,
        },
        {
          sourceKey: "old/b.txt",
          destinationKey: "new/b.txt",
          size: 20,
          deleteOriginalAfterCopy: true,
        },
      ],
      requiresMultipartCopy: true,
      warning: "copy then delete",
    });
    await waitForReport(queue, report.id);
    expect(queue.reports[0]).toEqual(expect.objectContaining({ retryable: true }));

    const retryReport = await queue.retryOperation(report.id);
    await waitForReport(queue, retryReport.id);

    expect(adapter.copyObject).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({
        sourceKey: "old/a.txt",
        destinationKey: "new/a.txt",
        size: 6 * 1024 * 1024 * 1024,
      }),
    );
    expect(
      vi
        .mocked(adapter.copyObject)
        .mock.calls.filter(([input]) => (input as { sourceKey: string }).sourceKey === "old/b.txt"),
    ).toHaveLength(1);
    expect(adapter.deleteObjects).toHaveBeenLastCalledWith(
      connectionId,
      "source",
      ["old/a.txt"],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        kind: "rename",
        status: "succeeded",
        succeeded: 1,
        failed: 0,
      }),
    );
    expect(queue.reports[0]).toEqual(expect.not.objectContaining({ retryable: true }));
  });

  it("retries failed rename report items with unknown sizes", async () => {
    let firstSourceFailure = true;
    const adapter = makeAdapter({
      copyObject: vi.fn(async (input: { sourceKey: string }) => {
        if (input.sourceKey === "old/unknown-size.txt" && firstSourceFailure) {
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
      items: [
        {
          sourceKey: "old/unknown-size.txt",
          destinationKey: "new/unknown-size.txt",
          deleteOriginalAfterCopy: true,
        },
      ],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });
    await waitForReport(queue, report.id);
    expect(queue.reports[0]).toEqual(expect.objectContaining({ retryable: true }));

    const retryReport = await queue.retryOperation(report.id);
    await waitForReport(queue, retryReport.id);

    expect(adapter.copyObject).toHaveBeenNthCalledWith(
      2,
      expect.not.objectContaining({ size: expect.any(Number) }),
    );
    expect(adapter.copyObject).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        sourceKey: "old/unknown-size.txt",
        destinationKey: "new/unknown-size.txt",
      }),
    );
    expect(adapter.deleteObjects).toHaveBeenLastCalledWith(
      connectionId,
      "source",
      ["old/unknown-size.txt"],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        kind: "rename",
        status: "succeeded",
        succeeded: 1,
        failed: 0,
      }),
    );
  });
});
