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
  makePartialRegistry,
  waitForCondition,
} from "./operationQueueDownloadTestHarness.js";

describe("operationQueue active download part cleanup", () => {
  it("cleans active running download part files on shutdown", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-shutdown-active-cleanup-"));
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
    const registry = makePartialRegistry();
    const queue = new OperationQueue(adapter, makeLogger(), registry);
    try {
      await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForCondition(() => (queue.transfers[0]?.bytesDone ?? 0) >= 3);
      await expect(stat(join(root, "file.txt.part"))).resolves.toBeDefined();

      await queue.shutdown();

      await expect(stat(join(root, "file.txt.part"))).rejects.toThrow("ENOENT");
      expect(registry.unregister).toHaveBeenCalledWith(join(root, "file.txt.part"));
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
