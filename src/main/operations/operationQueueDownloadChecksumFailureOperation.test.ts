/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { OperationQueue } from "./operationQueue.js";
import {
  connectionId,
  makeAdapter,
  makeLogger,
  makePartialRegistry,
  waitForReport,
} from "./operationQueueDownloadTestHarness.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

describe("operationQueue download checksum failure operation", () => {
  it("fails downloads with mismatched S3 additional checksums", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-checksum-fail-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ChecksumSHA1: "AAAAAAAAAAAAAAAAAAAAAAAAAAA=",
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
    const registry = makePartialRegistry();
    const queue = new OperationQueue(adapter, makeLogger(), registry);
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

      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          message: expect.stringContaining("sha1 checksum"),
        }),
      );
      await expect(stat(join(root, "hello.txt.part"))).rejects.toThrow("ENOENT");
      expect(registry.unregister).toHaveBeenCalledWith(join(root, "hello.txt.part"));
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("fails downloads with mismatched single-part MD5 ETags", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-md5-fail-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"00000000000000000000000000000000"',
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
    const registry = makePartialRegistry();
    const queue = new OperationQueue(adapter, makeLogger(), registry);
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

      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          message: expect.stringContaining("single-part MD5 ETag"),
        }),
      );
      await expect(stat(join(root, "hello.txt.part"))).rejects.toThrow("ENOENT");
      await expect(stat(join(root, "hello.txt"))).rejects.toThrow("ENOENT");
      expect(registry.unregister).toHaveBeenCalledWith(join(root, "hello.txt.part"));
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
