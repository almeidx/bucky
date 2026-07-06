/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdtemp, readFile, rm } from "node:fs/promises";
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

describe("operationQueue download operation", () => {
  it("normalizes download requests before recursive listing", async () => {
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(async function* () {}),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startDownload({
      connectionId: " conn ",
      bucket: " bucket ",
      keys: [],
      prefixes: [" prefix/ "],
      destination: " /tmp/download-root ",
      destinationKind: "directory",
      conflictPolicy: "overwrite",
    });

    await waitForReport(queue, report.id);

    expect(adapter.listObjectsRecursive).toHaveBeenCalledWith(
      "conn",
      "bucket",
      " prefix/ ",
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
  });

  it("rejects malformed download requests before reports or provider calls", async () => {
    const adapter = makeAdapter();
    const queue = new OperationQueue(adapter, makeLogger());

    await expect(queue.startDownload(undefined)).rejects.toThrow(
      "Download input must be an object",
    );

    expect(queue.reports).toHaveLength(0);
    expect(adapter.listObjectsRecursive).not.toHaveBeenCalled();
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
  });

  it("preserves selected prefix directories during recursive downloads", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-prefix-tree-"));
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
      listObjectsRecursive: vi.fn(async function* () {
        yield { key: "configs/nested/hello.txt" };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: [],
        prefixes: ["configs/"],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "configs", "nested", "hello.txt"), "utf8")).toBe("hello");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          destination: join(root, "configs", "nested", "hello.txt"),
          status: "succeeded",
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("skips recursive download rows outside the requested prefix", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-prefix-skip-"));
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
      listObjectsRecursive: vi.fn(async function* () {
        yield { key: "other/stray.txt" };
        yield { key: "configs/nested/hello.txt" };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: [],
        prefixes: ["configs/"],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(send).toHaveBeenCalledTimes(2);
      expect(await readFile(join(root, "configs", "nested", "hello.txt"), "utf8")).toBe("hello");
      await expect(readFile(join(root, "other", "stray.txt"), "utf8")).rejects.toThrow("ENOENT");
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "succeeded",
          succeeded: 1,
          failed: 0,
          canceled: 0,
          details: expect.arrayContaining([
            expect.objectContaining({
              key: "other/stray.txt",
              status: "skipped",
              message: "Skipped object outside requested prefix.",
            }),
            expect.objectContaining({
              key: "configs/nested/hello.txt",
              status: "succeeded",
            }),
          ]),
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
