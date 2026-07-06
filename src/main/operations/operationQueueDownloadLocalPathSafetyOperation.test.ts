/* oxlint-disable vitest/require-mock-type-parameters */
import { lstat, mkdir, mkdtemp, rm, stat, symlink } from "node:fs/promises";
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

describe("operationQueue download local path safety operation", () => {
  it("fails overwrite downloads before reading the body when the target is a directory", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-conflict-directory-"));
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
      await mkdir(join(root, "file.txt"));

      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(send).toHaveBeenCalledTimes(1);
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          message: "Local destination already exists and is not a regular file.",
        }),
      );
      expect(queue.reports[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          failed: 1,
        }),
      );
      await expect(stat(join(root, "file.txt.part"))).rejects.toThrow("ENOENT");
      await expect(stat(join(root, "file.txt"))).resolves.toEqual(
        expect.objectContaining({
          isDirectory: expect.any(Function),
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("treats dangling symlink download targets as existing local conflicts", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-conflict-symlink-"));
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
      await symlink("missing-target.txt", join(root, "file.txt"));

      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "ask",
      });

      await waitForReport(queue, report.id);

      expect(send).toHaveBeenCalledTimes(1);
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          message: "Local file already exists and no conflict policy was selected.",
        }),
      );
      const entry = await lstat(join(root, "file.txt"));
      expect(entry.isSymbolicLink()).toBe(true);
      await expect(stat(join(root, "file.txt.part"))).rejects.toThrow("ENOENT");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
