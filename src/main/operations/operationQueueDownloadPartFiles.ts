import type { Stats } from "node:fs";
import { lstat, rm } from "node:fs/promises";
import type { TransferItem } from "../../shared/types.js";

export interface DownloadPartialRegistry {
  register(path: string): Promise<void>;
  unregister(path: string): Promise<void>;
}

export interface DownloadResumeIdentity {
  etag?: string;
  contentLength?: number;
}

export async function prepareDownloadPartFile(input: {
  finalPath: string;
  previousResumeIdentity?: DownloadResumeIdentity;
  currentResumeIdentity: DownloadResumeIdentity;
  partialRegistry?: DownloadPartialRegistry;
}): Promise<{ partPath: string; bytesDone: number }> {
  const partPath = partPathForDestination(input.finalPath);
  const partEntry = await lstatIfExists(partPath);
  if (partEntry && !partEntry.isFile()) {
    throw new Error("Download part file already exists and is not a regular file.");
  }
  await input.partialRegistry?.register(partPath).catch(() => undefined);
  let bytesDone = partEntry?.size ?? 0;
  const partCoversKnownObject =
    input.currentResumeIdentity.contentLength !== undefined &&
    bytesDone >= input.currentResumeIdentity.contentLength;
  if (
    bytesDone > 0 &&
    (partCoversKnownObject ||
      !input.previousResumeIdentity ||
      downloadResumeIdentityChanged(input.previousResumeIdentity, input.currentResumeIdentity))
  ) {
    await rm(partPath, { force: true });
    bytesDone = 0;
  }
  return { partPath, bytesDone };
}

export async function cleanupTransferPartFile(
  partialRegistry: DownloadPartialRegistry | undefined,
  transfer: TransferItem,
): Promise<void> {
  if (transfer.destination) {
    const partPath = partPathForDestination(transfer.destination);
    await rm(partPath, { force: true });
    await partialRegistry?.unregister(partPath).catch(() => undefined);
  }
}

export async function unregisterMissingTransferPartFile(
  partialRegistry: DownloadPartialRegistry | undefined,
  transfer: TransferItem,
): Promise<void> {
  if (!transfer.destination) {
    return;
  }
  const partPath = partPathForDestination(transfer.destination);
  const exists = await lstat(partPath).then(
    () => true,
    (error) => !isMissingFileError(error),
  );
  if (!exists) {
    await partialRegistry?.unregister(partPath).catch(() => undefined);
  }
}

function partPathForDestination(destination: string): string {
  return destination + ".part";
}

function isMissingFileError(error: unknown): boolean {
  return Boolean(
    error && typeof error === "object" && (error as { code?: unknown }).code === "ENOENT",
  );
}

async function lstatIfExists(path: string): Promise<Stats | undefined> {
  return lstat(path).catch((error: unknown) => {
    if (isMissingFileError(error)) {
      return undefined;
    }
    throw error;
  });
}

function downloadResumeIdentityChanged(
  previous: DownloadResumeIdentity,
  current: DownloadResumeIdentity,
): boolean {
  if (!previous.etag || !current.etag) {
    return true;
  }
  if (previous.etag !== current.etag) {
    return true;
  }
  return (
    previous.contentLength !== undefined &&
    current.contentLength !== undefined &&
    previous.contentLength !== current.contentLength
  );
}
