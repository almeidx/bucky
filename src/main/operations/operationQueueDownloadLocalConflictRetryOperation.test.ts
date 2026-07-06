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

describe("operationQueue download local-conflict retry operation", () => {
  it("retries renamed local conflicts against the originally resolved target", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-retry-renamed-conflict-"));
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
      await writeFile(join(root, "file.txt"), "local");
      const failedReport = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "rename",
      });
      await waitForReport(queue, failedReport.id);
      const transfer = queue.transfers[0]!;

      expect(transfer).toEqual(
        expect.objectContaining({
          status: "failed",
          destination: join(root, "file (1).txt"),
        }),
      );
      await expect(stat(join(root, "file (1).txt.part"))).resolves.toBeDefined();
      await writeFile(join(root, "file (1).txt.part"), "hel");
      await rm(join(root, "file.txt"));

      const retryReport = await queue.retryTransfer(transfer.id);
      await waitForReport(queue, retryReport.id);

      expect(await readFile(join(root, "file (1).txt"), "utf8")).toBe("hello");
      await expect(readFile(join(root, "file.txt"), "utf8")).rejects.toThrow("ENOENT");
      expect(send.mock.calls[3]?.[0]?.input.Range).toBe("bytes=3-");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          destination: join(root, "file (1).txt"),
          attempts: 2,
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("retries renamed local conflicts with a new target when the previous target is occupied", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-retry-renamed-conflict-occupied-"));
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
      const failedReport = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "rename",
      });
      await waitForReport(queue, failedReport.id);
      const transfer = queue.transfers[0]!;

      expect(transfer).toEqual(
        expect.objectContaining({
          status: "failed",
          destination: join(root, "file (1).txt"),
        }),
      );
      await writeFile(join(root, "file (1).txt"), "occupied");

      const retryReport = await queue.retryTransfer(transfer.id);
      await waitForReport(queue, retryReport.id);

      expect(await readFile(join(root, "file.txt"), "utf8")).toBe("local");
      expect(await readFile(join(root, "file (1).txt"), "utf8")).toBe("occupied");
      expect(await readFile(join(root, "file (2).txt"), "utf8")).toBe("hello");
      expect(send.mock.calls[3]?.[0]?.input.Range).toBeUndefined();
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          destination: join(root, "file (2).txt"),
          attempts: 2,
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
