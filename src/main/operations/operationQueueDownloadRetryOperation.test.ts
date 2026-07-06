/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { OperationQueue } from "./operationQueue.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import {
  connectionId,
  failingReadable,
  makeAdapter,
  makeLogger,
  waitForReport,
} from "./operationQueueDownloadTestHarness.js";

describe("operationQueue download retry operation", () => {
  it("retries failed downloads with a Range request from the partial byte count", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-retry-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: failingReadable(),
      })
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["lo"]),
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
      const failedReport = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, failedReport.id);
      const transfer = queue.transfers[0]!;

      expect(transfer.status).toBe("failed");
      await writeFile(join(root, "file.txt.part"), "hel");

      const retryReport = await queue.retryTransfer(transfer.id);
      await waitForReport(queue, retryReport.id);

      expect(await readFile(join(root, "file.txt"), "utf8")).toBe("hello");
      expect(send.mock.calls[3]?.[0]?.input.Range).toBe("bytes=3-");
      expect(send.mock.calls[3]?.[0]?.input.IfMatch).toBe('"5d41402abc4b2a76b9719d911017c592"');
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

  it("restarts fresh downloads when a stale part file exists without retry identity", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-stale-part-fresh-download-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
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
      await writeFile(join(root, "file.txt.part"), "stale");

      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "file.txt"), "utf8")).toBe("hello");
      expect(send.mock.calls[1]?.[0]?.input.Range).toBeUndefined();
      expect(send.mock.calls[1]?.[0]?.input.IfMatch).toBeUndefined();
      await expect(stat(join(root, "file.txt.part"))).rejects.toThrow("ENOENT");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          attempts: 1,
          bytesDone: 5,
          message: "Download complete.",
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
