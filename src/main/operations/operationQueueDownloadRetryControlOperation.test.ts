/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { connectionConcurrency } from "../../shared/model.js";
import type { TransferId } from "../../shared/types.js";
import { OperationQueue } from "./operationQueue.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import {
  connectionId,
  deferred,
  failingReadable,
  hangingReadable,
  makeAdapter,
  makeLogger,
  waitForCondition,
  waitForReport,
} from "./operationQueueDownloadTestHarness.js";

describe("operationQueue download retry control operation", () => {
  it("cancels queued retries before issuing another provider GET", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-retry-cancel-queued-"));
    const gate = deferred();
    let retryGetCalls = 0;
    let activeBlockingGets = 0;
    const send = vi.fn(
      async (command: { constructor: { name: string }; input?: { Key?: string } }) => {
        if (command.constructor.name === "HeadObjectCommand") {
          return {
            ContentLength: 5,
            ETag: '"5d41402abc4b2a76b9719d911017c592"',
          };
        }
        if (command.input?.Key === "retry.txt") {
          retryGetCalls += 1;
          return { Body: failingReadable() };
        }
        if (command.input?.Key?.startsWith("block-")) {
          activeBlockingGets += 1;
          await gate.promise;
          return { Body: Readable.from(["hello"]) };
        }
        return { Body: Readable.from(["hello"]) };
      },
    );
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    const blockingKeys = Array.from(
      { length: connectionConcurrency() },
      (_item, index) => `block-${index}.txt`,
    );
    try {
      const failedReport = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["retry.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, failedReport.id);
      const failedTransfer = queue.transfers.find((item) => item.key === "retry.txt")!;
      expect(failedTransfer.status).toBe("failed");
      expect(failedTransfer.startedAt).toBeDefined();
      expect(failedTransfer.bytesDone).toBeGreaterThan(0);
      expect(failedTransfer.bytesTotal).toBe(5);
      expect(retryGetCalls).toBe(1);

      const blockingReport = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: blockingKeys,
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForCondition(() => activeBlockingGets === connectionConcurrency());

      const retryReport = await queue.retryTransfer(failedTransfer.id);
      expect(failedTransfer).toEqual(
        expect.objectContaining({
          status: "queued",
          message: "Retry queued.",
          error: undefined,
          startedAt: undefined,
          completedAt: undefined,
          bytesDone: 0,
          bytesTotal: undefined,
        }),
      );
      queue.cancelOperation(retryReport.id);

      gate.resolve();
      await waitForReport(queue, retryReport.id);
      await waitForReport(queue, blockingReport.id);

      expect(retryGetCalls).toBe(1);
      expect(failedTransfer.status).toBe("canceled");
      expect(queue.reports.find((report) => report.id === retryReport.id)).toEqual(
        expect.objectContaining({
          status: "canceled",
          canceled: 1,
          details: [
            expect.objectContaining({
              key: "retry.txt",
              status: "canceled",
              message: "Canceled before download started.",
            }),
          ],
        }),
      );
    } finally {
      gate.resolve();
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects retry requests for missing or still-running transfers", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-retry-invalid-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
      .mockResolvedValueOnce({ Body: hangingReadable() });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    try {
      await expect(queue.retryTransfer("missing" as TransferId)).rejects.toThrow(
        "Transfer cannot be retried.",
      );

      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForCondition(() => queue.transfers[0]?.status === "running");

      await expect(queue.retryTransfer(queue.transfers[0]!.id)).rejects.toThrow(
        "Only failed or canceled transfers can be retried.",
      );

      queue.cancelOperation(report.id);
      await waitForReport(queue, report.id);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
