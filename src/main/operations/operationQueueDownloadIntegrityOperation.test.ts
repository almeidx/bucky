/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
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

describe("operationQueue download integrity operation", () => {
  it("downloads objects through a part file, verifies MD5, and records completion", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-"));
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
    const registry = makePartialRegistry();
    const queue = new OperationQueue(adapter, makeLogger(), registry);
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["folder/hello.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "folder", "hello.txt"), "utf8")).toBe("hello");
      expect(send.mock.calls[0]?.[0]?.input.ChecksumMode).toBe("ENABLED");
      expect(registry.register).toHaveBeenCalledWith(join(root, "folder", "hello.txt.part"));
      expect(registry.unregister).toHaveBeenCalledWith(join(root, "folder", "hello.txt.part"));
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          bytesDone: 5,
          message: "Download complete.",
        }),
      );
      expect(queue.reports[0]?.summary).toContain("1 succeeded");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("treats malformed provider download content length as an unknown total", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-malformed-length-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: "5" as unknown as number })
      .mockResolvedValueOnce({ Body: Readable.from(["hello"]) });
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

      expect(await readFile(join(root, "hello.txt"), "utf8")).toBe("hello");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          bytesDone: 5,
          bytesTotal: undefined,
        }),
      );
      expect(queue.reports[0]?.summary).toContain("1 succeeded");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("fails truncated downloads when received bytes do not match Content-Length", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-length-fail-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["hel"]),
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
          message: "Downloaded byte count 3 did not match expected 5.",
          bytesDone: 3,
        }),
      );
      await expect(stat(join(root, "hello.txt.part"))).resolves.toBeDefined();
      await expect(stat(join(root, "hello.txt"))).rejects.toThrow("ENOENT");
      expect(registry.unregister).not.toHaveBeenCalled();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
