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
  makePartialRegistry,
  waitForReport,
} from "./operationQueueDownloadTestHarness.js";

describe("operationQueue download body operation", () => {
  it("does not fail successful downloads when partial registry writes fail", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-registry-fail-"));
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
    const registry = {
      register: vi.fn(async () => {
        throw new Error("registry write failed");
      }),
      unregister: vi.fn(async () => {
        throw new Error("registry cleanup failed");
      }),
    };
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
      expect(registry.register).toHaveBeenCalledWith(join(root, "folder", "hello.txt.part"));
      expect(registry.unregister).toHaveBeenCalledWith(join(root, "folder", "hello.txt.part"));
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          message: "Download complete.",
        }),
      );
      expect(queue.reports[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          succeeded: 1,
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("fails downloads safely when the provider returns no readable body", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-missing-body-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({});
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
        keys: ["broken.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          message: "Provider did not return a readable object body.",
        }),
      );
      expect(queue.reports[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          failed: 1,
        }),
      );
      await expect(stat(join(root, "broken.txt"))).rejects.toThrow("ENOENT");
      await expect(stat(join(root, "broken.txt.part"))).rejects.toThrow("ENOENT");
      expect(registry.register).toHaveBeenCalledWith(join(root, "broken.txt.part"));
      expect(registry.unregister).toHaveBeenCalledWith(join(root, "broken.txt.part"));
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
