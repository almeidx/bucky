/* oxlint-disable vitest/require-mock-type-parameters */
import { GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { mkdtemp, realpath, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { runDownloadTransfer } from "./operationQueueDownloadRunner.js";
import {
  makeContext,
  makeHost,
  makePartialRegistry,
  makeTransfer,
} from "./operationQueueDownloadRunnerTestHarness.js";

describe("operationQueueDownloadRunner", () => {
  it("downloads through a part file and completes the transfer", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "bucky-download-runner-")));
    try {
      const send = vi.fn(async (command: unknown) => {
        if (command instanceof HeadObjectCommand) {
          return { ContentLength: 5 };
        }
        if (command instanceof GetObjectCommand) {
          return { Body: Readable.from(["hello"]) };
        }
        throw new Error("unexpected command");
      });
      const partialRegistry = makePartialRegistry();
      const host = makeHost({ send, partialRegistry });
      const transfer = makeTransfer("file.txt");
      const onProgress = vi.fn();

      await runDownloadTransfer(host, {
        transfer,
        context: makeContext(root),
        onProgress,
      });

      const finalPath = join(root, "file.txt");
      await expect(readFile(finalPath, "utf8")).resolves.toBe("hello");
      const partPath = vi.mocked(partialRegistry.register).mock.calls[0]![0].path;
      await expect(stat(partPath)).rejects.toMatchObject({ code: "ENOENT" });
      expect(send.mock.calls.map((call) => call[0])).toEqual([
        expect.any(HeadObjectCommand),
        expect.any(GetObjectCommand),
      ]);
      expect(partialRegistry.register).toHaveBeenCalledWith(
        expect.objectContaining({
          path: expect.any(String),
          dev: expect.any(String),
          ino: expect.any(String),
          birthtimeNs: expect.any(String),
        }),
      );
      expect(partialRegistry.unregister).toHaveBeenCalledWith(
        vi.mocked(partialRegistry.register).mock.calls[0]![0],
      );
      expect(transfer).toEqual(
        expect.objectContaining({
          status: "succeeded",
          destination: finalPath,
          bytesDone: 5,
          bytesTotal: 5,
          attempts: 1,
          message: "Download complete.",
        }),
      );
      expect(onProgress).toHaveBeenCalled();
      expect(host.deleteAbortController).toHaveBeenCalledWith(transfer.id);
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("writes through its owned handle and refuses to finalize a replacement staging path", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-runner-replaced-"));
    try {
      const registry = makePartialRegistry();
      const originalPath = join(root, "original");
      const send = vi.fn(async (command: unknown) => {
        if (command instanceof HeadObjectCommand) return { ContentLength: 5 };
        const partPath = vi.mocked(registry.register).mock.calls[0]![0].path;
        await rename(partPath, originalPath);
        await writeFile(partPath, "unrelated");
        return { Body: Readable.from(["hello"]) };
      });
      const transfer = makeTransfer("file.txt");
      await runDownloadTransfer(makeHost({ send, partialRegistry: registry }), {
        transfer,
        context: makeContext(root),
      });
      const partPath = vi.mocked(registry.register).mock.calls[0]![0].path;

      expect(transfer).toEqual(
        expect.objectContaining({
          status: "failed",
          message: "Download staging file was replaced or removed.",
        }),
      );
      expect(await readFile(partPath, "utf8")).toBe("unrelated");
      expect(await readFile(originalPath, "utf8")).toBe("hello");
      await expect(stat(join(root, "file.txt"))).rejects.toMatchObject({ code: "ENOENT" });
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("skips an existing local target before object body reads", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "bucky-download-runner-skip-")));
    try {
      await writeFile(join(root, "file.txt"), "existing");
      const send = vi.fn(async (command: unknown) => {
        if (command instanceof HeadObjectCommand) {
          return { ContentLength: 5 };
        }
        throw new Error("body should not be requested");
      });
      const host = makeHost({ send });
      const transfer = makeTransfer("file.txt");

      await runDownloadTransfer(host, {
        transfer,
        context: makeContext(root, { conflictPolicy: "skip" }),
      });

      expect(send).toHaveBeenCalledOnce();
      expect(transfer).toEqual(
        expect.objectContaining({
          status: "skipped",
          message: "Skipped existing local file.",
          bytesDone: 0,
          bytesTotal: 5,
        }),
      );
      expect(host.partialRegistry?.register).not.toHaveBeenCalled();
      expect(host.deleteAbortController).toHaveBeenCalledWith(transfer.id);
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("records provider body failures and unregisters missing part files", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "bucky-download-runner-fail-")));
    try {
      const send = vi.fn(async (command: unknown) => {
        if (command instanceof HeadObjectCommand) {
          return { ContentLength: 5 };
        }
        throw new Error("provider denied");
      });
      const partialRegistry = makePartialRegistry();
      const host = makeHost({ send, partialRegistry });
      const transfer = makeTransfer("blocked.txt");

      await runDownloadTransfer(host, {
        transfer,
        context: makeContext(root),
      });

      const finalPath = join(root, "blocked.txt");
      expect(transfer).toEqual(
        expect.objectContaining({
          status: "failed",
          destination: finalPath,
          message: "provider denied",
        }),
      );
      expect(transfer.error).toEqual(expect.objectContaining({ message: "provider denied" }));
      expect(partialRegistry.register).toHaveBeenCalledWith(
        expect.objectContaining({
          path: expect.any(String),
          dev: expect.any(String),
          ino: expect.any(String),
          birthtimeNs: expect.any(String),
        }),
      );
      expect(partialRegistry.unregister).toHaveBeenCalledWith(
        vi.mocked(partialRegistry.register).mock.calls[0]![0],
      );
      expect(host.deleteAbortController).toHaveBeenCalledWith(transfer.id);
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });
});
