/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import { connectionConcurrency } from "../../shared/model.js";
import type { ConnectionId } from "../../shared/types.js";
import { OperationQueue } from "./operationQueue.js";
import {
  deferred,
  makeAdapter,
  makeLogger,
  waitForCondition,
  waitForReport,
} from "./operationQueueSimpleWriteTestHarness.js";

const connectionId = "conn" as ConnectionId;

describe("operationQueue simple write queued cancellation operation", () => {
  it("does not start queued simple write operations after cancellation", async () => {
    const releaseGate = deferred();
    const activeKeys = new Set<string>();
    const adapter = makeAdapter({
      putTags: vi.fn(async (_connectionId, _bucket, key) => {
        if (key === "queued.json") {
          throw new Error("Queued write should not start.");
        }
        activeKeys.add(key);
        await releaseGate.promise;
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    const activeReports = await Promise.all(
      Array.from({ length: connectionConcurrency() }, (_item, index) =>
        queue.startTagEdit({
          connectionId,
          bucket: "bucket",
          key: `active-${index}.json`,
          tags: { env: "prod" },
        }),
      ),
    );
    await waitForCondition(() => activeKeys.size === connectionConcurrency());

    const queuedReport = await queue.startTagEdit({
      connectionId,
      bucket: "bucket",
      key: "queued.json",
      tags: { env: "prod" },
    });
    queue.cancelOperation(queuedReport.id);
    releaseGate.resolve();

    await Promise.all(activeReports.map((report) => waitForReport(queue, report.id)));
    await waitForReport(queue, queuedReport.id);

    const queued = queue.reports.find((report) => report.id === queuedReport.id);
    expect(adapter.putTags).not.toHaveBeenCalledWith(
      connectionId,
      "bucket",
      "queued.json",
      expect.anything(),
      expect.anything(),
    );
    expect(queued).toEqual(
      expect.objectContaining({
        status: "canceled",
        canceled: 1,
        failed: 0,
      }),
    );
    expect(queued?.details[0]).toEqual(
      expect.objectContaining({
        key: "queued.json",
        status: "canceled",
        message: "Canceled before operation started.",
      }),
    );
  });

  it("cancels simple write operations from the queued notification before running", async () => {
    const adapter = makeAdapter({
      putTags: vi.fn(async () => {
        throw new Error("Provider write should not start after queued cancellation.");
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    let canceled = false;
    queue.onChange(() => {
      const report = queue.reports.find((item) => item.summary === "Tag edit queued.");
      if (!canceled && report?.status === "queued") {
        canceled = true;
        queue.cancelOperation(report.id);
      }
    });

    const report = await queue.startTagEdit({
      connectionId,
      bucket: "bucket",
      key: "queued-notification-cancel.json",
      tags: { env: "prod" },
    });
    await waitForReport(queue, report.id);

    expect(adapter.putTags).not.toHaveBeenCalled();
    expect(queue.reports.find((item) => item.id === report.id)).toEqual(
      expect.objectContaining({
        status: "canceled",
        canceled: 1,
        failed: 0,
      }),
    );
    expect(queue.reports.find((item) => item.id === report.id)?.details[0]).toEqual(
      expect.objectContaining({
        key: "queued-notification-cancel.json",
        status: "canceled",
        message: "Canceled before operation started.",
      }),
    );
  });
});
