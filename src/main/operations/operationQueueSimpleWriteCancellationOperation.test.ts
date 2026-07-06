/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { OperationQueue } from "./operationQueue.js";
import {
  deferred,
  makeAdapter,
  makeLogger,
  waitForReport,
} from "./operationQueueSimpleWriteTestHarness.js";

const connectionId = "conn" as ConnectionId;

describe("operationQueue simple write cancellation operation", () => {
  it("reports simple write-operation aborts as canceled instead of failed", async () => {
    const startGate = deferred();
    const releaseGate = deferred();
    let tagSignal: AbortSignal | undefined;
    const adapter = makeAdapter({
      putTags: vi.fn(async (_connectionId, _bucket, _key, _tags, options) => {
        tagSignal = options?.abortSignal;
        startGate.resolve();
        await releaseGate.promise;
        if (tagSignal?.aborted) {
          throw new DOMException("The operation was aborted.", "AbortError");
        }
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startTagEdit({
      connectionId,
      bucket: "bucket",
      key: "manifest.json",
      tags: { env: "prod" },
    });

    await startGate.promise;
    queue.cancelOperation(report.id);
    expect(tagSignal?.aborted).toBe(true);
    releaseGate.resolve();
    await waitForReport(queue, report.id);

    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "canceled",
        canceled: 1,
        failed: 0,
      }),
    );
    expect(queue.reports[0]?.details[0]).toEqual(
      expect.objectContaining({
        key: "manifest.json",
        status: "canceled",
        message: "Canceled before operation finished.",
      }),
    );
  });

  it("cancels simple write operations from the running notification before provider calls", async () => {
    const adapter = makeAdapter({
      putTags: vi.fn(async () => {
        throw new Error("Provider write should not start after immediate cancellation.");
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    let canceled = false;
    queue.onChange(() => {
      const report = queue.reports.find((item) => item.summary === "Tag edit queued.");
      if (!canceled && report?.status === "running") {
        canceled = true;
        queue.cancelOperation(report.id);
      }
    });

    const report = await queue.startTagEdit({
      connectionId,
      bucket: "bucket",
      key: "immediate-cancel.json",
      tags: { env: "prod" },
    });
    await waitForReport(queue, report.id);

    expect(adapter.putTags).not.toHaveBeenCalled();
    expect(queue.reports.find((item) => item.id === report.id)).toEqual(
      expect.objectContaining({
        status: "canceled",
        canceled: 1,
        failed: 0,
        details: [
          expect.objectContaining({
            key: "immediate-cancel.json",
            status: "canceled",
            message: "Canceled before operation started.",
          }),
        ],
      }),
    );
  });

  it("reports simple write operations as succeeded when the provider ignores abort and completes", async () => {
    const startGate = deferred();
    const releaseGate = deferred();
    let tagSignal: AbortSignal | undefined;
    const adapter = makeAdapter({
      putTags: vi.fn(async (_connectionId, _bucket, _key, _tags, options) => {
        tagSignal = options?.abortSignal;
        startGate.resolve();
        await releaseGate.promise;
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startTagEdit({
      connectionId,
      bucket: "bucket",
      key: "manifest.json",
      tags: { env: "prod" },
    });

    await startGate.promise;
    queue.cancelOperation(report.id);
    expect(tagSignal?.aborted).toBe(true);
    releaseGate.resolve();
    await waitForReport(queue, report.id);

    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "succeeded",
        succeeded: 1,
        canceled: 0,
        failed: 0,
      }),
    );
    expect(queue.reports[0]?.details[0]).toEqual(
      expect.objectContaining({
        key: "manifest.json",
        status: "succeeded",
        message: "Tags updated.",
      }),
    );
  });
});
