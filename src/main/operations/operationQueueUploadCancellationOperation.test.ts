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

describe("operationQueue upload cancellation operation", () => {
  it("cancels running uploads when an operation is canceled", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-cancel-running-"));
    const filePath = join(root, "slow.txt");
    const started = deferred();
    const release = deferred();
    try {
      await writeFile(filePath, "slow");
      const adapter = makeAdapter({
        putObject: vi.fn<S3Adapter["putObject"]>(async () => {
          started.resolve();
          await release.promise;
        }),
      });
      const queue = new OperationQueue(adapter, makeLogger());

      const report = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths: [filePath],
        conflictPolicy: "overwrite",
      });
      await started.promise;
      queue.cancelOperation(report.id);
      release.resolve();
      await waitForReport(queue, report.id);

      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "canceled",
          canceled: 1,
        }),
      );
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "canceled",
          message: "Canceled.",
        }),
      );
    } finally {
      release.resolve();
      await rm(root, { force: true, recursive: true });
    }
  });

  it("cancels queued uploads before they start", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-cancel-queued-"));
    const release = deferred();
    const paths = Array.from({ length: connectionConcurrency() + 1 }, (_item, index) =>
      join(root, `file-${index}.txt`),
    );
    const activeKeys = new Set<string>();
    try {
      await Promise.all(paths.map((path, index) => writeFile(path, `file-${index}`)));
      const putObject = vi.fn<S3Adapter["putObject"]>(async (input) => {
        activeKeys.add(input.key);
        await release.promise;
        await drainReadable(input.body);
      });
      const adapter = makeAdapter({ putObject });
      const queue = new OperationQueue(adapter, makeLogger());

      const report = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths,
        conflictPolicy: "overwrite",
      });

      await waitForCondition(
        () =>
          activeKeys.size === connectionConcurrency() &&
          queue.transfers.some((item) => item.status === "queued"),
      );
      const queued = queue.transfers.find((item) => item.status === "queued")!;
      queue.cancelTransfer(queued.id);
      const canceledSnapshot = {
        status: queued.status,
        message: queued.message,
        completedAt: queued.completedAt,
      };
      expect(canceledSnapshot).toEqual(
        expect.objectContaining({
          status: "canceled",
          message: "Canceled before upload started.",
          completedAt: expect.any(String),
        }),
      );

      release.resolve();
      await waitForReport(queue, report.id);

      expect({
        status: queued.status,
        message: queued.message,
        completedAt: queued.completedAt,
      }).toEqual(canceledSnapshot);
      expect(putObject.mock.calls.some((call) => call[0].key === queued.key)).toBe(false);
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "canceled",
          succeeded: connectionConcurrency(),
          canceled: 1,
        }),
      );
      expect(queue.reports.find((item) => item.id === report.id)?.details).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            key: queued.key,
            status: "canceled",
            message: "Canceled before upload started.",
          }),
        ]),
      );
    } finally {
      release.resolve();
      await rm(root, { force: true, recursive: true });
    }
  });
});
