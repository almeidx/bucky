/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import type { Logger } from "../logging/logger.js";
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

describe("operationQueue download prefix cancellation operation", () => {
  it("skips recursive download prefix listing after direct key cancellation", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-cancel-before-prefix-"));
    const adapter = makeAdapter({
      bundle: vi.fn(async () => {
        throw new Error("provider bundle should not start after cancellation");
      }),
      listObjectsRecursive: vi.fn(() => {
        throw new Error("prefix listing should not start after cancellation");
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    let canceled = false;
    queue.onChange(() => {
      const report = queue.reports.find((item) => item.kind === "download");
      if (!canceled && report?.status === "running" && queue.transfers.length === 1) {
        canceled = true;
        queue.cancelOperation(report.id);
      }
    });
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["direct.txt"],
        prefixes: ["prefix/"],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, report.id);

      expect(adapter.bundle).not.toHaveBeenCalled();
      expect(adapter.listObjectsRecursive).not.toHaveBeenCalled();
      expect(queue.transfers).toEqual([
        expect.objectContaining({
          key: "direct.txt",
          status: "canceled",
          message: "Canceled before download started.",
        }),
      ]);
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "canceled",
          succeeded: 0,
          failed: 0,
          canceled: 1,
          details: [
            expect.objectContaining({
              key: "direct.txt",
              status: "canceled",
              message: "Canceled before download started.",
            }),
          ],
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("stops recursive prefix downloads when the operation is canceled", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-cancel-prefix-"));
    const continueListing = deferred();
    const send = vi.fn(async (command: { input?: { Key?: string } }) => {
      if (command.constructor.name === "GetObjectCommand") {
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
      listObjectsRecursive: vi.fn(async function* () {
        yield { key: "prefix/a.txt" };
        await continueListing.promise;
        yield { key: "prefix/b.txt" };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: [],
        prefixes: ["prefix/"],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForCondition(() => queue.transfers.length === 1);
      queue.cancelOperation(report.id);
      continueListing.resolve();
      await waitForReport(queue, report.id);

      expect(queue.reports[0]).toEqual(
        expect.objectContaining({
          status: "canceled",
        }),
      );
      expect(queue.transfers).toHaveLength(1);
      expect(send.mock.calls.some(([command]) => command.input?.Key === "prefix/b.txt")).toBe(
        false,
      );
    } finally {
      continueListing.resolve();
      await rm(root, { recursive: true, force: true });
    }
  });

  it("reports recursive listing abort errors as canceled after operation cancellation", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-cancel-prefix-listing-abort-"));
    const continueListing = deferred();
    const warn = vi.fn(async () => undefined);
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(
        () =>
          ({
            [Symbol.asyncIterator]() {
              return this;
            },
            async next() {
              await continueListing.promise;
              throw new Error("provider observed abort");
            },
          }) as AsyncIterableIterator<{ key: string }>,
      ) as unknown as S3Adapter["listObjectsRecursive"],
    });
    const queue = new OperationQueue(adapter, { warn } as unknown as Logger);
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: [],
        prefixes: ["prefix/"],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForCondition(() => queue.reports[0]?.status === "running");
      queue.cancelOperation(report.id);
      continueListing.resolve();
      await waitForReport(queue, report.id);

      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "canceled",
          failed: 0,
          canceled: 0,
          summary: "download canceled: 0 succeeded, 0 failed, 0 canceled, 0 skipped.",
        }),
      );
      expect(warn).not.toHaveBeenCalled();
      expect(queue.transfers).toHaveLength(0);
    } finally {
      continueListing.resolve();
      await rm(root, { recursive: true, force: true });
    }
  });
});
