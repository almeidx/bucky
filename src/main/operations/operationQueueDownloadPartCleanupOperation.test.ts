/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdir, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { OperationId, TransferId } from "../../shared/types.js";
import { OperationQueue } from "./operationQueue.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import {
  connectionId,
  failingReadable,
  makeAdapter,
  makeLogger,
  makePartialRegistry,
  waitForReport,
} from "./operationQueueDownloadTestHarness.js";

describe("operationQueue download shutdown part cleanup", () => {
  it("cleans failed download part files on shutdown", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-shutdown-cleanup-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
      .mockResolvedValueOnce({ Body: failingReadable() });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const registry = {
      register: vi.fn(async (_path: string) => undefined),
      unregister: vi.fn(async () => {
        throw new Error("registry cleanup failed");
      }),
    };
    const logger = makeLogger();
    const queue = new OperationQueue(adapter, logger, registry);
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, report.id);

      expect(queue.transfers[0]?.status).toBe("failed");
      await expect(stat(join(root, "file.txt.part"))).resolves.toBeDefined();

      expect(await queue.cleanupIncompletePartFiles()).toBe(1);

      await expect(stat(join(root, "file.txt.part"))).rejects.toThrow("ENOENT");
      expect(registry.unregister).toHaveBeenCalledWith(join(root, "file.txt.part"));
      expect(logger.warn).not.toHaveBeenCalled();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("unregisters stale missing part paths without counting them as removed", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-shutdown-missing-part-"));
    const registry = makePartialRegistry();
    vi.mocked(registry.unregister).mockRejectedValueOnce(new Error("registry cleanup failed"));
    const logger = makeLogger();
    const queue = new OperationQueue(makeAdapter(), logger, registry);
    try {
      const finalPath = join(root, "missing.txt");
      queue.transfers.push({
        id: "transfer_missing_part" as TransferId,
        operationId: "operation_missing_part" as OperationId,
        kind: "download",
        status: "failed",
        connectionId,
        bucket: "bucket",
        key: "missing.txt",
        destination: finalPath,
        bytesDone: 0,
        attempts: 1,
        message: "Failed.",
      });

      expect(await queue.cleanupIncompletePartFiles()).toBe(0);

      expect(registry.unregister).toHaveBeenCalledWith(`${finalPath}.part`);
      expect(logger.warn).not.toHaveBeenCalled();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("continues shutdown partial cleanup when one path cannot be removed", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-shutdown-cleanup-isolated-"));
    const logger = makeLogger();
    vi.mocked(logger.warn).mockRejectedValueOnce(new Error("log write failed"));
    const registry = makePartialRegistry();
    const queue = new OperationQueue(makeAdapter(), logger, registry);
    try {
      const blockedFinal = join(root, "blocked.txt");
      const removableFinal = join(root, "removable.txt");
      await mkdir(`${blockedFinal}.part`);
      await writeFile(`${removableFinal}.part`, "partial");
      queue.transfers.push(
        {
          id: "transfer_blocked" as TransferId,
          operationId: "operation_blocked" as OperationId,
          kind: "download",
          status: "failed",
          connectionId,
          bucket: "bucket",
          key: "blocked.txt",
          destination: blockedFinal,
          bytesDone: 0,
          attempts: 1,
          message: "Failed.",
        },
        {
          id: "transfer_removable" as TransferId,
          operationId: "operation_blocked" as OperationId,
          kind: "download",
          status: "failed",
          connectionId,
          bucket: "bucket",
          key: "removable.txt",
          destination: removableFinal,
          bytesDone: 0,
          attempts: 1,
          message: "Failed.",
        },
      );

      expect(await queue.cleanupIncompletePartFiles()).toBe(1);

      await expect(stat(`${blockedFinal}.part`)).resolves.toBeDefined();
      await expect(stat(`${removableFinal}.part`)).rejects.toThrow("ENOENT");
      expect(registry.unregister).toHaveBeenCalledWith(`${removableFinal}.part`);
      expect(registry.unregister).not.toHaveBeenCalledWith(`${blockedFinal}.part`);
      expect(logger.warn).toHaveBeenCalledWith(
        "Failed to clean incomplete download part file",
        expect.objectContaining({ path: `${blockedFinal}.part` }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
