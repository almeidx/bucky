/* oxlint-disable vitest/require-mock-type-parameters */
import { readFile, rm, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { OperationQueue } from "./operationQueue.js";
import {
  connectionId,
  makeAdapter,
  makeLogger,
  waitForReport,
} from "./operationQueueDownloadTestHarness.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

describe("operationQueue download checksum fallback operation", () => {
  it("ignores malformed provider integrity headers during downloads", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-malformed-integrity-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: 123,
        ChecksumSHA256: 456,
      })
      .mockResolvedValueOnce({ Body: Readable.from(["hello"]) });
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
        keys: ["hello.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "hello.txt"), "utf8")).toBe("hello");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          bytesDone: 5,
          bytesTotal: 5,
        }),
      );
      expect(queue.reports[0]?.summary).toContain("1 succeeded");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("falls back to ETag verification when provider checksum headers are blank", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-blank-checksum-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
        ChecksumSHA256: " \t ",
      })
      .mockResolvedValueOnce({ Body: Readable.from(["hello"]) });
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
        keys: ["hello.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "hello.txt"), "utf8")).toBe("hello");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          bytesDone: 5,
          bytesTotal: 5,
        }),
      );
      expect(queue.reports[0]?.summary).toContain("1 succeeded");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
