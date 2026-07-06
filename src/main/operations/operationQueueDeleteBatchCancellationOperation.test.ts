/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import { OperationQueue } from "./operationQueue.js";
import {
  connectionId,
  deferred,
  makeAdapter,
  makeLogger,
  waitForReport,
} from "./operationQueueDeleteTestHarness.js";

describe("operationQueue delete batch cancellation operation", () => {
  it("records per-key canceled outcomes when a delete batch rejects after cancellation", async () => {
    const deleteStarted = deferred();
    let rejectDelete: (error: unknown) => void = () => undefined;
    const adapter = makeAdapter({
      deleteObjects: vi.fn(async () => {
        deleteStarted.resolve();
        return await new Promise<never>((_resolve, reject) => {
          rejectDelete = reject;
        });
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startDelete({
      connectionId,
      bucket: "bucket",
      keys: ["a.txt", "b.txt"],
      prefixes: [],
    });

    await deleteStarted.promise;
    queue.cancelOperation(report.id);
    rejectDelete(new Error("provider observed delete abort"));
    await waitForReport(queue, report.id);

    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "canceled",
        succeeded: 0,
        failed: 0,
        canceled: 2,
      }),
    );
    expect(queue.reports[0]?.summary).toContain("2 canceled");
    expect(queue.reports[0]?.details).toEqual([
      expect.objectContaining({
        key: "a.txt",
        status: "canceled",
        message: "Canceled before delete batch finished.",
      }),
      expect.objectContaining({
        key: "b.txt",
        status: "canceled",
        message: "Canceled before delete batch finished.",
      }),
    ]);
  });
});
