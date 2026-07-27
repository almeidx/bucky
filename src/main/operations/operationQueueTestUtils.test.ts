import { describe, expect, it } from "vitest";
import type { OperationQueue } from "./operationQueue.js";
import { waitForCondition, waitForReport } from "./operationQueueTestUtils.js";

function makeQueueStub(reports: Array<{ id: string; status: string }>): OperationQueue {
  return {
    reports,
    onChange: () => () => undefined,
  } as unknown as OperationQueue;
}

describe("operationQueueTestUtils", () => {
  describe("waitForCondition", () => {
    it("rejects with a deadline message naming the label and timeout once the deadline passes", async () => {
      await expect(
        waitForCondition(() => false, { timeoutMs: 50, label: "never" }),
      ).rejects.toThrow("waitForCondition (never) timed out after 50ms");
    });

    it("resolves once the predicate becomes true before the deadline", async () => {
      let ready = false;
      setImmediate(() => {
        ready = true;
      });
      await expect(waitForCondition(() => ready, { timeoutMs: 1000 })).resolves.toBeUndefined();
    });
  });

  describe("waitForReport", () => {
    it("rejects with a deadline message when no report ever appears", async () => {
      const queue = makeQueueStub([]);
      await expect(waitForReport(queue, "missing-id", { timeoutMs: 50 })).rejects.toThrow(
        "last status: no report",
      );
    });

    it("resolves immediately when a terminal report is already present", async () => {
      const queue = makeQueueStub([{ id: "done-id", status: "succeeded" }]);
      await expect(waitForReport(queue, "done-id", { timeoutMs: 50 })).resolves.toBeUndefined();
    });
  });
});
