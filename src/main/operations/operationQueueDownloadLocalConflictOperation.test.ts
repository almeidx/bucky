/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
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

describe("operationQueue download local conflict operation", () => {
  it("does not overwrite existing files when conflict policy is unresolved ask", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-conflict-"));
    const send = vi.fn().mockResolvedValueOnce({ ContentLength: 5 });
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

      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "ask",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "file.txt"), "utf8")).toBe("local");
      expect(queue.transfers[0]?.status).toBe("failed");
      expect(queue.transfers[0]?.message).toContain("no conflict policy");
      expect(send).toHaveBeenCalledTimes(1);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("overwrites existing regular files when local conflict policy is overwrite", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-conflict-overwrite-"));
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

      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "file.txt"), "utf8")).toBe("hello");
      expect(send).toHaveBeenCalledTimes(2);
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          destination: join(root, "file.txt"),
          status: "succeeded",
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
});
