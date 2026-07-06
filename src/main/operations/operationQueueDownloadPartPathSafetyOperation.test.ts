/* oxlint-disable vitest/require-mock-type-parameters */
import { lstat, mkdtemp, rm, stat, symlink } from "node:fs/promises";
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

describe("operationQueue download part path safety operation", () => {
  it("rejects existing symlink part files before reading the body", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-part-symlink-"));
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
      await symlink("outside.txt", join(root, "file.txt.part"));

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
          message: "Download part file already exists and is not a regular file.",
        }),
      );
      const partEntry = await lstat(join(root, "file.txt.part"));
      expect(partEntry.isSymbolicLink()).toBe(true);
      await expect(stat(join(root, "outside.txt"))).rejects.toThrow("ENOENT");
      await expect(stat(join(root, "file.txt"))).rejects.toThrow("ENOENT");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("fails closed on local path probe errors before reading the body", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-probe-error-"));
    const longName = "a".repeat(300);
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
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: [longName],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(send).toHaveBeenCalledTimes(1);
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          message: expect.stringContaining("ENAMETOOLONG"),
        }),
      );
      await expect(stat(join(root, `${longName}.part`))).rejects.toThrow("ENAMETOOLONG");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
