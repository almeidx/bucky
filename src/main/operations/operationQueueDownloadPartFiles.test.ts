/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { ConnectionId, OperationId, TransferId, TransferItem } from "../../shared/types.js";
import {
  cleanupTransferPartFile,
  prepareDownloadPartFile,
  unregisterMissingTransferPartFile,
  type DownloadPartialRegistry,
} from "./operationQueueDownloadPartFiles.js";

describe("operationQueueDownloadPartFiles", () => {
  it("resumes a same-session part file when the remote identity is unchanged", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-part-resume-"));
    try {
      const finalPath = join(root, "object.txt");
      await writeFile(`${finalPath}.part`, "he");
      const partialRegistry = makePartialRegistry();

      const result = await prepareDownloadPartFile({
        finalPath,
        previousResumeIdentity: { etag: '"etag"', contentLength: 5 },
        currentResumeIdentity: { etag: '"etag"', contentLength: 5 },
        partialRegistry,
      });

      expect(result).toEqual({ partPath: `${finalPath}.part`, bytesDone: 2 });
      await expect(readFile(`${finalPath}.part`, "utf8")).resolves.toBe("he");
      expect(partialRegistry.register).toHaveBeenCalledWith(`${finalPath}.part`);
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("discards stale or complete part files before a fresh download", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-part-stale-"));
    try {
      const finalPath = join(root, "object.txt");
      await writeFile(`${finalPath}.part`, "hello");

      const result = await prepareDownloadPartFile({
        finalPath,
        currentResumeIdentity: { etag: '"etag"', contentLength: 5 },
      });

      expect(result).toEqual({ partPath: `${finalPath}.part`, bytesDone: 0 });
      await expect(stat(`${finalPath}.part`)).rejects.toMatchObject({ code: "ENOENT" });
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("rejects non-file part paths before provider body reads", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-part-nonfile-"));
    try {
      const finalPath = join(root, "object.txt");
      await mkdir(`${finalPath}.part`);

      await expect(
        prepareDownloadPartFile({
          finalPath,
          currentResumeIdentity: { etag: '"etag"', contentLength: 5 },
        }),
      ).rejects.toThrow("Download part file already exists and is not a regular file.");
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("cleans canceled parts and unregisters missing failed parts", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-part-cleanup-"));
    try {
      const finalPath = join(root, "object.txt");
      await writeFile(`${finalPath}.part`, "partial");
      const partialRegistry = makePartialRegistry();
      const transfer = makeTransfer(finalPath);

      await cleanupTransferPartFile(partialRegistry, transfer);

      await expect(stat(`${finalPath}.part`)).rejects.toMatchObject({ code: "ENOENT" });
      expect(partialRegistry.unregister).toHaveBeenCalledWith(`${finalPath}.part`);

      await unregisterMissingTransferPartFile(partialRegistry, transfer);

      expect(partialRegistry.unregister).toHaveBeenCalledTimes(2);
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });
});

function makePartialRegistry(): DownloadPartialRegistry {
  return {
    register: vi.fn(async () => undefined),
    unregister: vi.fn(async () => undefined),
  };
}

function makeTransfer(destination: string): TransferItem {
  return {
    id: "transfer_download" as TransferId,
    operationId: "op_download" as OperationId,
    kind: "download",
    status: "running",
    connectionId: "conn" as ConnectionId,
    bucket: "bucket",
    key: "object.txt",
    destination,
    bytesDone: 0,
    attempts: 1,
    message: "Downloading.",
  };
}
