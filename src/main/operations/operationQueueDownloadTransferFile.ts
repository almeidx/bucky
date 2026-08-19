import { type S3Client } from "@aws-sdk/client-s3";
import { createWriteStream } from "node:fs";
import { mkdir, open, rename } from "node:fs/promises";
import { dirname } from "node:path";
import { pipeline } from "node:stream/promises";
import { type DownloadRequest, type TransferItem } from "../../shared/types.js";
import { verifyDownload } from "./operationQueueDownloadIntegrity.js";
import {
  type DownloadPartialRegistry,
  type DownloadResumeIdentity,
  prepareDownloadPartFile,
} from "./operationQueueDownloadPartFiles.js";
import {
  buildDownloadGetCommand,
  type DownloadObjectHead,
} from "./operationQueueDownloadProviderRequests.js";
import { bodyToReadable, progressTransform } from "./operationQueueTransferBodyStreams.js";

export async function writeDownloadTransferFile(input: {
  client: Pick<S3Client, "send">;
  request: DownloadRequest;
  transfer: TransferItem;
  finalPath: string;
  previousResumeIdentity?: DownloadResumeIdentity;
  head: DownloadObjectHead;
  partialRegistry?: DownloadPartialRegistry;
  signal: AbortSignal;
  onResumeIdentityAccepted(identity: DownloadResumeIdentity): void;
  onProgress?: () => void;
  onWriteProgress?: () => void;
}): Promise<void> {
  await mkdir(dirname(input.finalPath), { recursive: true });
  const partFile = await prepareDownloadPartFile({
    finalPath: input.finalPath,
    previousResumeIdentity: input.previousResumeIdentity,
    currentResumeIdentity: input.head.resumeIdentity,
    partialRegistry: input.partialRegistry,
  });
  input.onResumeIdentityAccepted(input.head.resumeIdentity);
  input.transfer.bytesDone = partFile.bytesDone;
  input.onProgress?.();
  throwIfAborted(input.signal);
  const response = await input.client.send(
    buildDownloadGetCommand(input.request, input.transfer.key, partFile.bytesDone, input.head.etag),
    { abortSignal: input.signal },
  );
  throwIfAborted(input.signal);
  await writeDownloadBodyToPart({
    body: response.Body,
    path: partFile.partPath,
    append: partFile.bytesDone > 0,
    signal: input.signal,
    onProgress: (bytes) => {
      input.transfer.bytesDone += bytes;
      input.onProgress?.();
      input.onWriteProgress?.();
    },
  });
  throwIfAborted(input.signal);
  await fsyncFile(partFile.partPath);
  await verifyDownload(
    partFile.partPath,
    input.head.etag,
    input.head.contentLength,
    input.head.checksum,
  );
  throwIfAborted(input.signal);
  await rename(partFile.partPath, input.finalPath);
  await fsyncDirectory(dirname(input.finalPath));
  await input.partialRegistry?.unregister(partFile.partPath).catch(() => undefined);
}

function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) {
    throw new Error("Canceled.");
  }
}

export async function writeDownloadBodyToPart(input: {
  body: unknown;
  path: string;
  append: boolean;
  signal: AbortSignal;
  onProgress(bytes: number): void;
}): Promise<void> {
  await pipeline(
    await bodyToReadable(input.body),
    progressTransform(input.onProgress),
    createWriteStream(input.path, { flags: input.append ? "a" : "w" }),
    { signal: input.signal },
  );
}

export async function fsyncFile(path: string): Promise<void> {
  const handle = await open(path, "r");
  try {
    await handle.sync();
  } finally {
    await handle.close();
  }
}

export async function fsyncDirectory(path: string): Promise<void> {
  const handle = await open(path, "r").catch(() => undefined);
  if (!handle) {
    return;
  }
  try {
    await handle.sync().catch(() => undefined);
  } finally {
    await handle.close().catch(() => undefined);
  }
}
