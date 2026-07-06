/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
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

describe("operationQueue download local name safety operation", () => {
  it("sanitizes reserved local path names while preserving the prefix tree", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-reserved-"));
    const send = vi
      .fn()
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
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["prefix/NUL.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "prefix", "_"), "utf8")).toBe("hello");
      await expect(stat(join(root, "prefix", "NUL.txt"))).rejects.toThrow("ENOENT");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          destination: join(root, "prefix", "_"),
          status: "succeeded",
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("maps separator-only object keys to a safe local placeholder file", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-separator-key-"));
    const send = vi
      .fn()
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
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["/"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "_"), "utf8")).toBe("hello");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          destination: join(root, "_"),
          status: "succeeded",
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
