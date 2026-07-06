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

describe("operationQueue download checksum operation", () => {
  it("prefers S3 additional SHA256 checksums over ETag verification", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-checksum-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"00000000000000000000000000000000"',
        ChecksumSHA256: "LPJNul+wow4m6DsqxbninhsWHlwfp0JecwQzYpOLmCQ=",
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
      expect(queue.transfers[0]?.status).toBe("succeeded");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("verifies S3 additional CRC checksums before accepting downloads", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-crc-checksum-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"00000000000000000000000000000000"',
        ChecksumCRC32C: "mnG7TA==",
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
      })
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"00000000000000000000000000000000"',
        ChecksumCRC32: "NhCmhg==",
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
      const crc32cReport = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["crc32c.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, crc32cReport.id);

      const crc32Report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["crc32.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, crc32Report.id);

      expect(await readFile(join(root, "crc32c.txt"), "utf8")).toBe("hello");
      expect(await readFile(join(root, "crc32.txt"), "utf8")).toBe("hello");
      expect(queue.transfers.map((transfer) => transfer.status)).toEqual([
        "succeeded",
        "succeeded",
      ]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
