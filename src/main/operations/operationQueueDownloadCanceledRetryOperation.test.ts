/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { OperationQueue } from "./operationQueue.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import {
  connectionId,
  makeAdapter,
  makeLogger,
  waitForReport,
} from "./operationQueueDownloadTestHarness.js";

describe("operationQueue download canceled retry operation", () => {
  it("retries canceled transfers after the local conflict is cleared", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-retry-canceled-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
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
      await writeFile(join(root, "file.txt"), "local");
      const canceledReport = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "cancel",
      });
      await waitForReport(queue, canceledReport.id);
      const transfer = queue.transfers[0]!;

      expect(transfer.status).toBe("canceled");
      await rm(join(root, "file.txt"));

      const retryReport = await queue.retryTransfer(transfer.id);
      await waitForReport(queue, retryReport.id);

      expect(await readFile(join(root, "file.txt"), "utf8")).toBe("hello");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          attempts: 2,
          message: "Download complete.",
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
