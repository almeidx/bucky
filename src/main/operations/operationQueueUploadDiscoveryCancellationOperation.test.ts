import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { OperationQueue } from "./operationQueue.js";
import { makeAdapter, makeLogger, waitForReport } from "./operationQueueUploadTestHarness.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

const connectionId = "conn" as ConnectionId;

describe("operationQueue upload discovery cancellation operation", () => {
  it("stops queueing discovered upload files after operation cancellation", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-cancel-during-queue-"));
    const directoryPath = join(root, "site");
    try {
      await mkdir(directoryPath);
      await writeFile(join(directoryPath, "a.txt"), "a");
      await writeFile(join(directoryPath, "b.txt"), "b");
      await writeFile(join(directoryPath, "c.txt"), "c");
      const adapter = makeAdapter({
        putObject: vi.fn<S3Adapter["putObject"]>(async () => {
          throw new Error("upload should not start after queue-time cancellation");
        }) as S3Adapter["putObject"],
      });
      const queue = new OperationQueue(adapter, makeLogger());
      let canceled = false;
      queue.onChange(() => {
        const report = queue.reports.find((item) => item.kind === "upload");
        if (!canceled && report?.status === "running" && queue.transfers.length > 0) {
          canceled = true;
          queue.cancelOperation(report.id);
        }
      });

      const report = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths: [directoryPath],
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, report.id);

      expect(adapter.putObject).not.toHaveBeenCalled();
      expect(queue.transfers).toHaveLength(1);
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          key: "uploads/site/a.txt",
          status: "canceled",
          message: "Canceled before upload started.",
        }),
      );
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "canceled",
          succeeded: 0,
          failed: 0,
          canceled: 1,
          summary: "upload canceled: 0 succeeded, 0 failed, 1 canceled, 0 skipped.",
        }),
      );
      expect(queue.reports.find((item) => item.id === report.id)?.details).toEqual([
        expect.objectContaining({
          key: "uploads/site/a.txt",
          status: "canceled",
          message: "Canceled before upload started.",
        }),
      ]);
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("stops walking sibling upload directory entries after operation cancellation", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-cancel-nested-walk-"));
    const directoryPath = join(root, "site");
    try {
      await mkdir(join(directoryPath, "a"), { recursive: true });
      await writeFile(join(directoryPath, "a", "one.txt"), "one");
      await writeFile(join(directoryPath, "z.txt"), "z");
      const adapter = makeAdapter({
        putObject: vi.fn<S3Adapter["putObject"]>(async () => {
          throw new Error("upload should not start after nested walk cancellation");
        }) as S3Adapter["putObject"],
      });
      const queue = new OperationQueue(adapter, makeLogger());
      let canceled = false;
      queue.onChange(() => {
        const report = queue.reports.find((item) => item.kind === "upload");
        if (!canceled && report?.status === "running" && queue.transfers.length > 0) {
          canceled = true;
          queue.cancelOperation(report.id);
        }
      });

      const report = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths: [directoryPath],
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, report.id);

      expect(adapter.putObject).not.toHaveBeenCalled();
      expect(queue.transfers).toHaveLength(1);
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          key: "uploads/site/a/one.txt",
          status: "canceled",
          message: "Canceled before upload started.",
        }),
      );
      expect(queue.transfers.some((item) => item.key === "uploads/site/z.txt")).toBe(false);
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "canceled",
          succeeded: 0,
          failed: 0,
          canceled: 1,
          summary: "upload canceled: 0 succeeded, 0 failed, 1 canceled, 0 skipped.",
        }),
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });
});
