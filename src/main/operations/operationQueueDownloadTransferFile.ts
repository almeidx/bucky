import type { S3Client } from "@aws-sdk/client-s3";
import { mkdir, rename } from "node:fs/promises";
import { dirname } from "node:path";
import type { DownloadRequest, TransferItem } from "../../shared/types.js";
import { fsyncDirectory, fsyncFile, writeDownloadBodyToPart } from "./operationQueueDownloadIO.js";
import { verifyDownload } from "./operationQueueDownloadIntegrity.js";
import {
  prepareDownloadPartFile,
  type DownloadPartialRegistry,
  type DownloadResumeIdentity,
} from "./operationQueueDownloadPartFiles.js";
import {
  buildDownloadGetCommand,
  type DownloadObjectHead,
} from "./operationQueueDownloadProviderRequests.js";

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
