import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { connectionConcurrency } from "../../shared/model.js";
import type { ConnectionId } from "../../shared/types.js";
import { OperationQueue } from "./operationQueue.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import {
  deferred,
  drainReadable,
  makeAdapter,
  makeLogger,
  waitForCondition,
  waitForReport,
} from "./operationQueueUploadTestHarness.js";

const connectionId = "conn" as ConnectionId;

describe("operationQueue queued upload retry cancellation", () => {
  it("cancels queued upload transfer retries before provider writes", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-transfer-retry-cancel-"));
    const filePath = join(root, "retry.txt");
    const blockerPaths = Array.from({ length: connectionConcurrency() }, (_item, index) =>
      join(root, `blocker-${index}.txt`),
    );
    const releaseBlockers = deferred();
    const runningBlockers = new Set<string>();
    try {
      await writeFile(filePath, "retry");
      await Promise.all(blockerPaths.map((path, index) => writeFile(path, `blocker-${index}`)));
      let retryAttempts = 0;
      const putObject = vi.fn<S3Adapter["putObject"]>(async (input) => {
        if (input.key === "uploads/retry.txt") {
          retryAttempts += 1;
          await drainReadable(input.body);
          if (retryAttempts === 1) {
            throw new Error("temporary upload failure");
          }
          throw new Error("retry upload should not start after queued cancellation");
        }
        runningBlockers.add(input.key);
        await releaseBlockers.promise;
        await drainReadable(input.body);
      });
      const adapter = makeAdapter({ putObject });
      const queue = new OperationQueue(adapter, makeLogger());

      const failedReport = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths: [filePath],
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, failedReport.id);
      const transfer = queue.transfers[0]!;
      expect(transfer.status).toBe("failed");

      const blockingReport = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths: blockerPaths,
        conflictPolicy: "overwrite",
      });
      await waitForCondition(() => runningBlockers.size === connectionConcurrency());

      const retryReport = await queue.retryTransfer(transfer.id);
      await waitForCondition(() => transfer.status === "queued");
      queue.cancelTransfer(transfer.id);
      const canceledSnapshot = {
        status: transfer.status,
        message: transfer.message,
        completedAt: transfer.completedAt,
      };

      releaseBlockers.resolve();
      await waitForReport(queue, retryReport.id);
      await waitForReport(queue, blockingReport.id);

      expect(canceledSnapshot).toEqual(
        expect.objectContaining({
          status: "canceled",
          message: "Canceled before upload started.",
          completedAt: expect.any(String),
        }),
      );
      expect({
        status: transfer.status,
        message: transfer.message,
        completedAt: transfer.completedAt,
      }).toEqual(canceledSnapshot);
      expect(
        putObject.mock.calls.filter((call) => call[0].key === "uploads/retry.txt"),
      ).toHaveLength(1);
      expect(queue.reports.find((item) => item.id === retryReport.id)).toEqual(
        expect.objectContaining({
          status: "canceled",
          canceled: 1,
          failed: 0,
          details: [
            expect.objectContaining({
              key: "uploads/retry.txt",
              status: "canceled",
              message: "Canceled before upload started.",
            }),
          ],
        }),
      );
    } finally {
      releaseBlockers.resolve();
      await rm(root, { force: true, recursive: true });
    }
  });
});
