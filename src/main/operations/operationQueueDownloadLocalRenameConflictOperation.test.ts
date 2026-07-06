/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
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

describe("operationQueue download local rename conflict operation", () => {
  it("fails safely when local conflict rename cannot find a free path", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-conflict-rename-full-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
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
      await writeFile(join(root, "file.txt"), "local");
      const occupiedNames = Array.from({ length: 9_999 }, (_item, index) =>
        join(root, `file (${index + 1}).txt`),
      );
      for (let index = 0; index < occupiedNames.length; index += 250) {
        await Promise.all(
          occupiedNames.slice(index, index + 250).map((path) => writeFile(path, "existing")),
        );
      }

      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "rename",
      });

      await waitForReport(queue, report.id, 5_000);

      expect(send).toHaveBeenCalledTimes(1);
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          message: "Could not find a non-conflicting local file name.",
        }),
      );
      expect(queue.reports[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          failed: 1,
        }),
      );
      await expect(stat(join(root, "file.txt.part"))).rejects.toThrow("ENOENT");
      expect(await readFile(join(root, "file.txt"), "utf8")).toBe("local");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("renames local conflicts with extension-preserving names", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-conflict-rename-"));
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
      await writeFile(join(root, "file.txt"), "local");
      await writeFile(join(root, "file (1).txt"), "existing");

      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "rename",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "file.txt"), "utf8")).toBe("local");
      expect(await readFile(join(root, "file (1).txt"), "utf8")).toBe("existing");
      expect(await readFile(join(root, "file (2).txt"), "utf8")).toBe("hello");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          destination: join(root, "file (2).txt"),
          status: "succeeded",
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("renames extensionless local conflicts without inventing an extension", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-conflict-rename-extensionless-"));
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
      await writeFile(join(root, "README"), "local");
      await writeFile(join(root, "README (1)"), "existing");

      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["README"],
        prefixes: [],
        destination: root,
        conflictPolicy: "rename",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "README"), "utf8")).toBe("local");
      expect(await readFile(join(root, "README (1)"), "utf8")).toBe("existing");
      expect(await readFile(join(root, "README (2)"), "utf8")).toBe("hello");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          destination: join(root, "README (2)"),
          status: "succeeded",
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
