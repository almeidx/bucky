/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { OperationQueue } from "./operationQueue.js";
import {
  connectionId,
  makeAdapter,
  makeLogger,
  waitForReport,
} from "./operationQueueDownloadTestHarness.js";

describe("operationQueue download pre-queue cancellation operation", () => {
  it("cancels direct downloads from running notification before queueing keys", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-cancel-running-direct-"));
    const adapter = makeAdapter({
      bundle: vi.fn(async () => {
        throw new Error("provider bundle should not start after cancellation");
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    let canceled = false;
    queue.onChange(() => {
      const report = queue.reports.find((item) => item.kind === "download");
      if (!canceled && report?.status === "running") {
        canceled = true;
        queue.cancelOperation(report.id);
      }
    });
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["first.txt", "second.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, report.id);

      expect(adapter.bundle).not.toHaveBeenCalled();
      expect(queue.transfers).toEqual([]);
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "canceled",
          succeeded: 0,
          failed: 0,
          canceled: 0,
          details: [],
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
