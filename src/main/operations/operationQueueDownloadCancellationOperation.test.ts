/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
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

describe("operationQueue download cancellation operation", () => {
  it("stops running downloads when provider head requests ignore abort", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-cancel-ignored-head-"));
    const releaseHead = deferred();
    const send = vi.fn(async () => {
      if (send.mock.calls.length === 1) {
        await releaseHead.promise;
        return { ContentLength: 5 };
      }
      return { Body: Readable.from("hello") };
    });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForCondition(() => queue.transfers[0]?.status === "running");
      const transfer = queue.transfers[0]!;
      queue.cancelTransfer(transfer.id);
      releaseHead.resolve();
      await waitForReport(queue, report.id);

      expect(send).toHaveBeenCalledTimes(1);
      expect(transfer.status).toBe("canceled");
      expect(queue.reports[0]).toEqual(
        expect.objectContaining({
          status: "canceled",
          canceled: 1,
          details: [
            expect.objectContaining({
              key: "file.txt",
              status: "canceled",
            }),
          ],
        }),
      );
      await expect(stat(join(root, "file.txt"))).rejects.toThrow("ENOENT");
      await expect(stat(join(root, "file.txt.part"))).rejects.toThrow("ENOENT");
    } finally {
      releaseHead.resolve();
      await rm(root, { recursive: true, force: true });
    }
  });

  it("stops running downloads when provider get requests ignore abort", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-cancel-ignored-get-"));
    const releaseGet = deferred();
    const send = vi.fn(async () => {
      if (send.mock.calls.length === 1) {
        return { ContentLength: 5 };
      }
      await releaseGet.promise;
      return { Body: Readable.from("hello") };
    });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForCondition(() => send.mock.calls.length === 2);
      const transfer = queue.transfers[0]!;
      queue.cancelTransfer(transfer.id);
      releaseGet.resolve();
      await waitForReport(queue, report.id);

      expect(send).toHaveBeenCalledTimes(2);
      expect(transfer.status).toBe("canceled");
      expect(queue.reports[0]).toEqual(
        expect.objectContaining({
          status: "canceled",
          canceled: 1,
          details: [
            expect.objectContaining({
              key: "file.txt",
              status: "canceled",
            }),
          ],
        }),
      );
      await expect(stat(join(root, "file.txt"))).rejects.toThrow("ENOENT");
      await expect(stat(join(root, "file.txt.part"))).rejects.toThrow("ENOENT");
    } finally {
      releaseGet.resolve();
      await rm(root, { recursive: true, force: true });
    }
  });
});
