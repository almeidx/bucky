import { lstat, rm } from "node:fs/promises";
import type { TransferItem } from "../../shared/types.js";
import type { Logger } from "../logging/logger.js";
import type { DownloadPartialRegistry } from "./operationQueueDownloadRunner.js";

interface CleanupIncompleteDownloadPartFilesInput {
  transfers: readonly TransferItem[];
  partialRegistry?: DownloadPartialRegistry;
  logger: Logger;
}

export async function cleanupIncompleteDownloadPartFiles({
  transfers,
  partialRegistry,
  logger,
}: CleanupIncompleteDownloadPartFilesInput): Promise<number> {
  const paths = new Set(
    transfers
      .filter((transfer) => transfer.kind === "download")
      .filter((transfer) => transfer.status !== "succeeded" && transfer.status !== "skipped")
      .map((transfer) => transfer.destination)
      .filter((destination): destination is string => Boolean(destination))
      .map(partPathForDestination),
  );
  let removed = 0;
  for (const path of paths) {
    try {
      const exists = await lstat(path).then(
        () => true,
        (error) => !isMissingFileError(error),
      );
      if (!exists) {
        await partialRegistry?.unregister(path).catch(() => undefined);
        continue;
      }
      await rm(path, { force: true });
      await partialRegistry?.unregister(path).catch(() => undefined);
      removed += 1;
    } catch (error) {
      await logger
        .warn("Failed to clean incomplete download part file", { path, error })
        .catch(() => undefined);
    }
  }
  return removed;
}

function partPathForDestination(destination: string): string {
  return destination + ".part";
}

function isMissingFileError(error: unknown): boolean {
  return Boolean(
    error && typeof error === "object" && (error as { code?: unknown }).code === "ENOENT",
  );
}
