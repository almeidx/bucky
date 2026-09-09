import type { TransferId, TransferItem } from "../../shared/types.js";
import type { Logger } from "../logging/logger.js";
import type { DownloadTransferContext } from "./operationQueueDownloadRunner.js";
import {
  cleanupTransferPartFile,
  type DownloadPartialRegistry,
} from "./operationQueueDownloadPartFiles.js";

interface CleanupIncompleteDownloadPartFilesInput {
  transfers: readonly TransferItem[];
  downloadContexts: ReadonlyMap<TransferId, DownloadTransferContext>;
  partialRegistry?: DownloadPartialRegistry;
  logger: Logger;
}

export async function cleanupIncompleteDownloadPartFiles({
  transfers,
  downloadContexts,
  partialRegistry,
  logger,
}: CleanupIncompleteDownloadPartFilesInput): Promise<number> {
  let removed = 0;
  for (const transfer of transfers) {
    if (
      transfer.kind !== "download" ||
      transfer.status === "succeeded" ||
      transfer.status === "skipped"
    )
      continue;
    const ownedPart = downloadContexts.get(transfer.id)?.ownedPart;
    if (!ownedPart) continue;
    try {
      if (await cleanupTransferPartFile(partialRegistry, ownedPart)) removed += 1;
    } catch (error) {
      await logger
        .warn("Failed to clean incomplete download part file", { path: ownedPart.path, error })
        .catch(() => undefined);
    }
  }
  return removed;
}
