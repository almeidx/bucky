/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { OperationQueue } from "./operationQueue.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import {
  connectionId,
  hangingReadable,
  makeAdapter,
  makeLogger,
  waitForCondition,
  waitForReport,
} from "./operationQueueDownloadTestHarness.js";

describe("operationQueue canceled download part cleanup", () => {
  it("deletes canceled download part files", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-cancel-cleanup-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
      .mockResolvedValueOnce({ Body: hangingReadable() });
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
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForCondition(() => (queue.transfers[0]?.bytesDone ?? 0) >= 3);
      const transfer = queue.transfers[0]!;
      queue.cancelTransfer(transfer.id);
      await waitForReport(queue, report.id);

      expect(transfer.status).toBe("canceled");
      await expect(stat(join(root, "file.txt.part"))).rejects.toThrow("ENOENT");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("deletes canceled download part files even when partial registry cleanup fails", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-cancel-registry-cleanup-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
      .mockResolvedValueOnce({ Body: hangingReadable() });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const registry = {
      register: vi.fn(async () => undefined),
      unregister: vi.fn(async () => {
        throw new Error("registry cleanup failed");
      }),
    };
    const queue = new OperationQueue(adapter, makeLogger(), registry);
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForCondition(() => (queue.transfers[0]?.bytesDone ?? 0) >= 3);
      const transfer = queue.transfers[0]!;
      queue.cancelTransfer(transfer.id);
      await waitForReport(queue, report.id);

      expect(transfer.status).toBe("canceled");
      expect(registry.unregister).toHaveBeenCalledWith(join(root, "file.txt.part"));
      await expect(stat(join(root, "file.txt.part"))).rejects.toThrow("ENOENT");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
