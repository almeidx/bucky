/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { OperationQueue } from "./operationQueue.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import {
  connectionId,
  makeAdapter,
  makeLogger,
  makePartialRegistry,
  waitForReport,
} from "./operationQueueDownloadValidationTestHarness.js";

describe("operationQueue download validation operation", () => {
  it("unregisters missing failed-download part paths when cleanup registry rejects", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-missing-failed-part-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
      .mockRejectedValueOnce(new Error("provider read failed"));
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const registry = makePartialRegistry();
    vi.mocked(registry.unregister).mockRejectedValueOnce(new Error("registry cleanup failed"));
    const queue = new OperationQueue(adapter, makeLogger(), registry);
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["missing-part.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      const partPath = join(root, "missing-part.txt.part");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          message: "provider read failed",
          destination: join(root, "missing-part.txt"),
        }),
      );
      await expect(stat(partPath)).rejects.toThrow("ENOENT");
      expect(registry.register).toHaveBeenCalledWith(partPath);
      expect(registry.unregister).toHaveBeenCalledWith(partPath);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
