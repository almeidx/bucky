/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { OperationQueue } from "./operationQueue.js";
import {
  connectionId,
  makeAdapter,
  makeLogger,
  waitForReport,
} from "./operationQueueDownloadTestHarness.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

describe("operationQueue download local conflict terminal operation", () => {
  it("reports skipped downloads when local conflict policy is skip", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-conflict-skip-"));
    const send = vi.fn().mockResolvedValueOnce({ ContentLength: 5 });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    try {
      await writeFile(join(root, "file.txt"), "local");

      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "skip",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "file.txt"), "utf8")).toBe("local");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "skipped",
          message: "Skipped existing local file.",
        }),
      );
      expect(queue.reports[0]).toEqual(
        expect.objectContaining({
          status: "skipped",
          summary: expect.stringContaining("1 skipped"),
        }),
      );
      expect(queue.reports[0]?.details[0]).toEqual(
        expect.objectContaining({
          status: "skipped",
          message: "Skipped existing local file.",
        }),
      );
      expect(send).toHaveBeenCalledTimes(1);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("reports canceled downloads when local conflict policy is cancel", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-conflict-cancel-"));
    const send = vi.fn().mockResolvedValueOnce({ ContentLength: 5 });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    try {
      await writeFile(join(root, "file.txt"), "local");

      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "cancel",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "file.txt"), "utf8")).toBe("local");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "canceled",
          message: "Canceled because the local file already exists.",
        }),
      );
      expect(queue.reports[0]).toEqual(
        expect.objectContaining({
          status: "canceled",
          summary: expect.stringContaining("1 canceled"),
        }),
      );
      expect(queue.reports[0]?.details[0]).toEqual(
        expect.objectContaining({
          status: "canceled",
          message: "Canceled because the local file already exists.",
        }),
      );
      expect(send).toHaveBeenCalledTimes(1);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
