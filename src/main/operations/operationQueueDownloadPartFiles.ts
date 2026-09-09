import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { open, type FileHandle } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import {
  openOwnedPartialFile,
  ownsPartialFile,
  partialFileIdentity,
  removeOwnedPartialFile,
  type OwnedPartialFile,
} from "../storage/ownedPartialFile.js";

export interface DownloadPartialRegistry {
  register(file: OwnedPartialFile): Promise<void>;
  unregister(file: OwnedPartialFile): Promise<void>;
}

export interface DownloadResumeIdentity {
  etag?: string;
  contentLength?: number;
}

export async function prepareDownloadPartFile(input: {
  finalPath: string;
  ownedPart?: OwnedPartialFile;
  previousResumeIdentity?: DownloadResumeIdentity;
  currentResumeIdentity: DownloadResumeIdentity;
  partialRegistry?: DownloadPartialRegistry;
}): Promise<{
  partPath: string;
  ownedPart: OwnedPartialFile;
  handle: FileHandle;
  bytesDone: number;
}> {
  let ownedPart = input.ownedPart;
  let handle = ownedPart ? await openOwnedPartialFile(ownedPart) : undefined;
  if (!handle) {
    if (ownedPart) await input.partialRegistry?.unregister(ownedPart).catch(() => undefined);
    const path = join(dirname(resolve(input.finalPath)), `.bucky-download-${randomUUID()}.part`);
    handle = await open(
      path,
      constants.O_CREAT | constants.O_EXCL | constants.O_RDWR | constants.O_NOFOLLOW,
      0o600,
    );
    ownedPart = undefined;
    try {
      ownedPart = partialFileIdentity(path, await handle.stat({ bigint: true }));
      await input.partialRegistry?.register(ownedPart);
    } catch (error) {
      await handle.close();
      if (ownedPart) await removeOwnedPartialFile(ownedPart);
      throw error;
    }
  }
  try {
    let bytesDone = (await handle.stat()).size;
    const partCoversKnownObject =
      input.currentResumeIdentity.contentLength !== undefined &&
      bytesDone >= input.currentResumeIdentity.contentLength;
    if (
      bytesDone > 0 &&
      (partCoversKnownObject ||
        !input.previousResumeIdentity ||
        downloadResumeIdentityChanged(input.previousResumeIdentity, input.currentResumeIdentity))
    ) {
      await handle.truncate(0);
      bytesDone = 0;
    }
    return { partPath: ownedPart!.path, ownedPart: ownedPart!, handle, bytesDone };
  } catch (error) {
    await handle.close();
    throw error;
  }
}

export async function cleanupTransferPartFile(
  partialRegistry: DownloadPartialRegistry | undefined,
  ownedPart?: OwnedPartialFile,
): Promise<boolean> {
  if (!ownedPart) return false;
  const removed = await removeOwnedPartialFile(ownedPart);
  await partialRegistry?.unregister(ownedPart).catch(() => undefined);
  return removed;
}

export async function unregisterMissingTransferPartFile(
  partialRegistry: DownloadPartialRegistry | undefined,
  ownedPart?: OwnedPartialFile,
): Promise<void> {
  if (ownedPart && !(await ownsPartialFile(ownedPart))) {
    await partialRegistry?.unregister(ownedPart).catch(() => undefined);
  }
}

function downloadResumeIdentityChanged(
  previous: DownloadResumeIdentity,
  current: DownloadResumeIdentity,
): boolean {
  if (!previous.etag || !current.etag || previous.etag !== current.etag) return true;
  return (
    previous.contentLength !== undefined &&
    current.contentLength !== undefined &&
    previous.contentLength !== current.contentLength
  );
}
