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

describe("operationQueue upload skip conflict operation", () => {
  it("skips upload objects that already exist when remote conflict policy is skip", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-skip-"));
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
        conflictPolicy: "skip",
      });

      await waitForReport(queue, report.id);

      expect(adapter.headObject).toHaveBeenCalledWith(
        connectionId,
        "bucket",
        "uploads/exists.txt",
        false,
        expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
      );
      expect(adapter.putObject).not.toHaveBeenCalled();
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          kind: "upload",
          status: "skipped",
          itemCount: 1,
          succeeded: 0,
        }),
      );
      expect(queue.reports.find((item) => item.id === report.id)?.details[0]).toEqual(
        expect.objectContaining({
          key: "uploads/exists.txt",
          status: "skipped",
          message: "Skipped existing remote object.",
        }),
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("uploads when remote skip policy finds no existing object", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-skip-missing-"));
    const filePath = join(root, "fresh.txt");
    try {
      await writeFile(filePath, "fresh");
      const putObject = vi.fn<S3Adapter["putObject"]>(async (input) => {
        await drainReadable(input.body);
      });
      const adapter = makeAdapter({ putObject });
      const queue = new OperationQueue(adapter, makeLogger());

      const report = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        paths: [filePath],
        conflictPolicy: "skip",
      });
      await waitForReport(queue, report.id);

      expect(adapter.headObject).toHaveBeenCalledWith(
        connectionId,
        "bucket",
        "fresh.txt",
        false,
        expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
      );
      expect(putObject).toHaveBeenCalledWith(
        expect.objectContaining({
          key: "fresh.txt",
          size: 5,
        }),
      );
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "succeeded",
          succeeded: 1,
          failed: 0,
        }),
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });
});
