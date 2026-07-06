/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { connectionConcurrency } from "../../shared/model.js";
import { OperationQueue } from "./operationQueue.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import {
  connectionId,
  deferred,
  makeAdapter,
  makeLogger,
  waitForCondition,
  waitForReport,
} from "./operationQueueDownloadTestHarness.js";

describe("operationQueue download queued cancellation operation", () => {
  it("cancels queued downloads before they start", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-cancel-queued-"));
    const gate = deferred();
    const send = vi.fn(async (command: { input?: { Key?: string } }) => {
      if (command.constructor.name === "GetObjectCommand") {
        await gate.promise;
        return { Body: Readable.from(["hello"]) };
      }
      return { ContentLength: 5 };
    });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    const keys = Array.from(
      { length: connectionConcurrency() + 1 },
      (_item, index) => `file-${index}.txt`,
    );
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys,
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForCondition(() => queue.transfers.some((item) => item.status === "queued"));
      const queued = queue.transfers.find((item) => item.status === "queued")!;
      queue.cancelTransfer(queued.id);
      const canceledSnapshot = {
        status: queued.status,
        message: queued.message,
        completedAt: queued.completedAt,
      };
      expect(canceledSnapshot.completedAt).toBeDefined();
      await new Promise((resolve) => setTimeout(resolve, 5));
      gate.resolve();
      await waitForReport(queue, report.id);

      expect({
        status: queued.status,
        message: queued.message,
        completedAt: queued.completedAt,
      }).toEqual(canceledSnapshot);
      expect(queue.reports[0]).toEqual(
        expect.objectContaining({
          status: "canceled",
        }),
      );
      expect(send.mock.calls.some(([command]) => command.input?.Key === queued.key)).toBe(false);
    } finally {
      gate.resolve();
      await rm(root, { recursive: true, force: true });
    }
  });

  it("cancels queued downloads through operation cancellation before provider reads", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-cancel-operation-queued-"));
    const gate = deferred();
    const send = vi.fn(
      async (command: { constructor: { name: string }; input?: { Key?: string } }) => {
        if (command.constructor.name === "GetObjectCommand") {
          await gate.promise;
          return { Body: Readable.from(["hello"]) };
        }
        return { ContentLength: 5 };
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
    const keys = Array.from(
      { length: connectionConcurrency() + 1 },
      (_item, index) => `operation-file-${index}.txt`,
    );
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys,
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForCondition(() => queue.transfers.some((item) => item.status === "queued"));
      const queued = queue.transfers.find((item) => item.status === "queued")!;
      queue.cancelOperation(report.id);
      gate.resolve();
      await waitForReport(queue, report.id);

      expect(queued.status).toBe("canceled");
      expect(send.mock.calls.some(([command]) => command.input?.Key === queued.key)).toBe(false);
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "canceled",
          canceled: expect.any(Number),
        }),
      );
      expect(queue.reports.find((item) => item.id === report.id)?.details).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            key: queued.key,
            status: "canceled",
            message: "Canceled before download started.",
          }),
        ]),
      );
    } finally {
      gate.resolve();
      await rm(root, { recursive: true, force: true });
    }
  });
});
