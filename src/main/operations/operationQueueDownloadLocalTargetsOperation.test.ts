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

describe("operationQueue download local targets operation", () => {
  it("preserves exact download destination paths with edge spaces", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-destination-spaces-"));
    const destination = join(root, " downloads ");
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
        keys: ["file.txt"],
        prefixes: [],
        destination,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(destination, "file.txt"), "utf8")).toBe("hello");
      await expect(stat(join(root, " downloads", "file.txt"))).rejects.toThrow("ENOENT");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          destination: join(destination, "file.txt"),
          status: "succeeded",
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("downloads a single object to an exact selected file path", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-file-"));
    const finalPath = join(root, "custom-name.txt");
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
        destination: finalPath,
        destinationKind: "file",
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(finalPath, "utf8")).toBe("hello");
      expect(registry.register).toHaveBeenCalledWith(`${finalPath}.part`);
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          destination: finalPath,
          status: "succeeded",
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
