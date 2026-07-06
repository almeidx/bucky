import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { OperationQueue } from "./operationQueue.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import {
  drainReadable,
  makeAdapter,
  makeLogger,
  waitForReport,
} from "./operationQueueUploadTestHarness.js";

const connectionId = "conn" as ConnectionId;

describe("operationQueue upload retry operation", () => {
  it("retries failed upload transfers", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-transfer-retry-"));
    const filePath = join(root, "retry.txt");
    try {
      await writeFile(filePath, "retry");
      let attempts = 0;
      const putObject = vi.fn<S3Adapter["putObject"]>(async (input) => {
        attempts += 1;
        await drainReadable(input.body);
        if (attempts === 1) {
          throw new Error("temporary upload failure");
        }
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

      const retryReport = await queue.retryTransfer(transfer.id);
      await waitForReport(queue, retryReport.id);

      expect(retryReport.kind).toBe("upload");
      expect(putObject).toHaveBeenCalledTimes(2);
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          attempts: 2,
          bytesDone: 5,
          bytesTotal: 5,
          message: "Upload complete.",
        }),
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("retries only failed upload report items", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-operation-retry-"));
    const okPath = join(root, "ok.txt");
    const retryPath = join(root, "retry.txt");
    try {
      await writeFile(okPath, "ok");
      await writeFile(retryPath, "retry");
      let retryAttempts = 0;
      const putObject = vi.fn<S3Adapter["putObject"]>(async (input) => {
        await drainReadable(input.body);
        if (input.key === "uploads/retry.txt") {
          retryAttempts += 1;
          if (retryAttempts === 1) {
            throw new Error("temporary upload failure");
          }
        }
      });
      const adapter = makeAdapter({ putObject });
      const queue = new OperationQueue(adapter, makeLogger());

      const failedReport = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths: [okPath, retryPath],
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, failedReport.id);
      expect(queue.reports.find((item) => item.id === failedReport.id)).toEqual(
        expect.objectContaining({
          status: "failed",
          succeeded: 1,
          failed: 1,
          retryable: true,
        }),
      );

      const retryReport = await queue.retryOperation(failedReport.id);
      await waitForReport(queue, retryReport.id);

      expect(putObject.mock.calls.map((call) => call[0].key)).toEqual([
        "uploads/ok.txt",
        "uploads/retry.txt",
        "uploads/retry.txt",
      ]);
      expect(queue.reports.find((item) => item.id === retryReport.id)).toEqual(
        expect.objectContaining({
          kind: "upload",
          status: "succeeded",
          succeeded: 1,
          failed: 0,
        }),
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("rejects upload operation retries when failed details no longer match attempted items", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-stale-operation-retry-"));
    const filePath = join(root, "retry.txt");
    try {
      await writeFile(filePath, "retry");
      const adapter = makeAdapter({
        putObject: vi.fn<S3Adapter["putObject"]>(async (input) => {
          await drainReadable(input.body);
          throw new Error("temporary upload failure");
        }),
      });
      const queue = new OperationQueue(adapter, makeLogger());

      const failedReport = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths: [filePath],
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, failedReport.id);
      const failed = queue.reports.find((item) => item.id === failedReport.id)!;
      expect(failed).toEqual(
        expect.objectContaining({
          status: "failed",
          retryable: true,
        }),
      );

      failed.details = [
        {
          key: "uploads/missing.txt",
          status: "failed",
          message: "Old failed detail from a stale report.",
        },
      ];

      await expect(queue.retryOperation(failedReport.id)).rejects.toThrow(
        "Upload report has no failed file uploads to retry.",
      );
      expect(adapter.putObject).toHaveBeenCalledTimes(1);
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });
});
