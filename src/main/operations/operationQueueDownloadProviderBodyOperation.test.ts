/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdtemp, readFile, rm } from "node:fs/promises";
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

describe("operationQueue download provider body operation", () => {
  it("fails downloads safely when iterable provider bodies yield unsupported chunks", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-bad-chunk-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 1,
      })
      .mockResolvedValueOnce({
        Body: [{ unexpected: true }],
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
        keys: ["bad-chunk.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          message: "Provider returned unsupported object body chunk.",
        }),
      );
      await expect(readFile(join(root, "bad-chunk.txt"), "utf8")).rejects.toThrow("ENOENT");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("fails downloads safely when Node stream bodies yield unsupported chunks", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-bad-stream-chunk-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 1,
      })
      .mockResolvedValueOnce({
        Body: Readable.from([{ unexpected: true }], { objectMode: true }),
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
        keys: ["bad-stream-chunk.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          message: "Provider returned unsupported object body chunk.",
        }),
      );
      expect(queue.reports[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          failed: 1,
        }),
      );
      await expect(readFile(join(root, "bad-stream-chunk.txt"), "utf8")).rejects.toThrow("ENOENT");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
