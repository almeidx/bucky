import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { OperationQueue } from "./operationQueue.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import { makeAdapter, makeLogger, waitForReport } from "./operationQueueUploadTestHarness.js";

const connectionId = "conn" as ConnectionId;

describe("operationQueue upload conflict operation", () => {
  it("cancels upload items when remote conflict policy is cancel", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-cancel-conflict-"));
    const filePath = join(root, "exists.txt");
    try {
      await writeFile(filePath, "present");
      const adapter = makeAdapter({
        headObject: vi.fn<S3Adapter["headObject"]>(async () => ({
          bucket: "bucket",
          key: "uploads/exists.txt",
          escapedKey: "uploads/exists.txt",
          s3Uri: "s3://bucket/uploads/exists.txt",
          metadata: {},
        })) as S3Adapter["headObject"],
        putObject: vi.fn<S3Adapter["putObject"]>(async () => undefined),
      });
      const queue = new OperationQueue(adapter, makeLogger());

      const report = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths: [filePath],
        conflictPolicy: "cancel",
      });
      await waitForReport(queue, report.id);

      expect(adapter.putObject).not.toHaveBeenCalled();
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "canceled",
          canceled: 1,
        }),
      );
      expect(queue.reports.find((item) => item.id === report.id)?.details[0]).toEqual(
        expect.objectContaining({
          key: "uploads/exists.txt",
          status: "canceled",
          message: "Canceled because the remote object already exists.",
        }),
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("fails upload conflict probes that return non-missing provider errors", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-conflict-probe-failure-"));
    const filePath = join(root, "blocked.txt");
    try {
      await writeFile(filePath, "blocked");
      const adapter = makeAdapter({
        headObject: vi.fn<S3Adapter["headObject"]>(async () => {
          throw {
            name: "AccessDenied",
            message: "Access denied",
            $metadata: { httpStatusCode: 403, requestId: "REQ-UPLOAD-HEAD" },
          };
        }) as S3Adapter["headObject"],
        putObject: vi.fn<S3Adapter["putObject"]>(async () => undefined),
      });
      const queue = new OperationQueue(adapter, makeLogger());

      const report = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths: [filePath],
        conflictPolicy: "skip",
      });
      await waitForReport(queue, report.id);

      expect(adapter.putObject).not.toHaveBeenCalled();
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "failed",
          failed: 1,
          retryable: true,
        }),
      );
      expect(queue.reports.find((item) => item.id === report.id)?.details[0]).toEqual(
        expect.objectContaining({
          key: "uploads/blocked.txt",
          status: "failed",
          error: expect.objectContaining({ category: "access-denied" }),
        }),
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });
});
