import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { OperationQueue } from "./operationQueue.js";
import { makeAdapter, makeLogger, waitForReport } from "./operationQueueUploadTestHarness.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

const connectionId = "conn" as ConnectionId;

describe("operationQueue upload pre-discovery cancellation operation", () => {
  it("cancels directory uploads during discovery before transfer rows are queued", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-cancel-discovery-"));
    const directoryPath = join(root, "site");
    try {
      await mkdir(directoryPath);
      await writeFile(join(directoryPath, "index.html"), "<h1>Home</h1>");
      const adapter = makeAdapter({
        putObject: vi.fn<S3Adapter["putObject"]>(async () => {
          throw new Error("upload should not start after discovery cancellation");
        }) as S3Adapter["putObject"],
      });
      const queue = new OperationQueue(adapter, makeLogger());

      const report = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths: [directoryPath],
        conflictPolicy: "overwrite",
      });
      queue.cancelOperation(report.id);
      await waitForReport(queue, report.id);

      expect(adapter.putObject).not.toHaveBeenCalled();
      expect(queue.transfers).toHaveLength(0);
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "canceled",
          succeeded: 0,
          failed: 0,
          canceled: 0,
          summary: "upload canceled: 0 succeeded, 0 failed, 0 canceled, 0 skipped.",
        }),
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("cancels uploads from the running notification before discovering local paths", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-cancel-before-discovery-"));
    const filePath = join(root, "queued.txt");
    try {
      await writeFile(filePath, "queued");
      const adapter = makeAdapter({
        putObject: vi.fn<S3Adapter["putObject"]>(async () => {
          throw new Error("upload should not start after immediate cancellation");
        }) as S3Adapter["putObject"],
      });
      const queue = new OperationQueue(adapter, makeLogger());
      let canceled = false;
      queue.onChange(() => {
        const report = queue.reports.find((item) => item.summary.startsWith("Upload running:"));
        if (!canceled && report?.status === "running") {
          canceled = true;
          queue.cancelOperation(report.id);
        }
      });

      const report = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths: [filePath],
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, report.id);

      expect(adapter.putObject).not.toHaveBeenCalled();
      expect(queue.transfers).toHaveLength(0);
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "canceled",
          succeeded: 0,
          failed: 0,
          canceled: 0,
          summary: "upload canceled: 0 succeeded, 0 failed, 0 canceled, 0 skipped.",
        }),
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("cancels upload discovery failures when the operation was already aborted", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-cancel-missing-discovery-"));
    const missingPath = join(root, "missing.txt");
    try {
      const adapter = makeAdapter({
        putObject: vi.fn<S3Adapter["putObject"]>(async () => {
          throw new Error("upload should not start after discovery cancellation");
        }) as S3Adapter["putObject"],
      });
      const queue = new OperationQueue(adapter, makeLogger());

      const report = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths: [missingPath],
        conflictPolicy: "overwrite",
      });
      queue.cancelOperation(report.id);
      await waitForReport(queue, report.id);

      expect(adapter.putObject).not.toHaveBeenCalled();
      expect(queue.transfers).toHaveLength(0);
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "canceled",
          failed: 0,
          canceled: 0,
          summary: "upload canceled: 0 succeeded, 0 failed, 0 canceled, 0 skipped.",
        }),
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });
});
