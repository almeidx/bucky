import type { S3Client } from "@aws-sdk/client-s3";
import { Writable } from "node:stream";
import { mkdir, open, rename, type FileHandle } from "node:fs/promises";
import { dirname } from "node:path";
import { pipeline } from "node:stream/promises";
import type { DownloadRequest, TransferItem } from "../../shared/types.js";
import {
  ownsPartialFile,
  removeOwnedPartialFile,
  type OwnedPartialFile,
} from "../storage/ownedPartialFile.js";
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
import type { DownloadDirectoryGuard } from "./operationQueueDownloadDirectory.js";

export async function writeDownloadTransferFile(input: {
  client: Pick<S3Client, "send">;
  request: DownloadRequest;
  transfer: TransferItem;
  finalPath: string;
  directoryGuard?: DownloadDirectoryGuard;
  previousResumeIdentity?: DownloadResumeIdentity;
  ownedPart?: OwnedPartialFile;
  onPartFileAccepted(file: OwnedPartialFile): void;
  head: DownloadObjectHead;
  partialRegistry?: DownloadPartialRegistry;
  signal: AbortSignal;
  onResumeIdentityAccepted(identity: DownloadResumeIdentity): void;
  onProgress?: () => void;
  onWriteProgress?: () => void;
}): Promise<void> {
  if (input.directoryGuard) {
    if (input.ownedPart) await input.directoryGuard.validate(input.ownedPart.path);
    await input.directoryGuard.validate(input.finalPath, true);
    await input.directoryGuard.revalidate();
  } else {
    await mkdir(dirname(input.finalPath), { recursive: true });
  }
  const partFile = await prepareDownloadPartFile({
    finalPath: input.finalPath,
    ownedPart: input.ownedPart,
    previousResumeIdentity: input.previousResumeIdentity,
    currentResumeIdentity: input.head.resumeIdentity,
    partialRegistry: input.partialRegistry,
  });
  input.onPartFileAccepted(partFile.ownedPart);
  try {
    input.onResumeIdentityAccepted(input.head.resumeIdentity);
    input.transfer.bytesDone = partFile.bytesDone;
    input.onProgress?.();
    input.signal.throwIfAborted();
    await input.directoryGuard?.validate(partFile.partPath);
    await input.directoryGuard?.revalidate();
    const response = await input.client.send(
      buildDownloadGetCommand(
        input.request,
        input.transfer.key,
        partFile.bytesDone,
        input.head.etag,
      ),
      { abortSignal: input.signal },
    );
    const body = await bodyToReadable(response.Body);
    try {
      input.signal.throwIfAborted();
      await input.directoryGuard?.revalidate();
      await writeDownloadBodyToPart({
        body,
        handle: partFile.handle,
        offset: partFile.bytesDone,
        signal: input.signal,
        onProgress: (bytes) => {
          input.transfer.bytesDone += bytes;
          input.onProgress?.();
          input.onWriteProgress?.();
        },
      });
    } finally {
      // Validation can fail after GET but before pipeline takes ownership of the body.
      body.destroy();
    }
    input.signal.throwIfAborted();
    await input.directoryGuard?.revalidate();
    await partFile.handle.sync();
    await verifyDownload(
      partFile.handle,
      input.head.etag,
      input.head.contentLength,
      input.head.checksum,
      async () => {
        await input.directoryGuard?.revalidate();
        await removeOwnedPartialFile(partFile.ownedPart);
      },
    );
    input.signal.throwIfAborted();
    if (!(await ownsPartialFile(partFile.ownedPart))) {
      throw new Error("Download staging file was replaced or removed.");
    }
    input.signal.throwIfAborted();
    await input.directoryGuard?.revalidate();
    input.signal.throwIfAborted();
    await rename(partFile.partPath, input.finalPath);
    await fsyncDirectory(dirname(input.finalPath));
    await input.partialRegistry?.unregister(partFile.ownedPart).catch(() => undefined);
  } finally {
    await partFile.handle.close();
  }
}

async function writeDownloadBodyToPart(input: {
  body: NodeJS.ReadableStream;
  handle: FileHandle;
  offset: number;
  signal: AbortSignal;
  onProgress(bytes: number): void;
}): Promise<void> {
  let position = input.offset;
  // The pipeline may destroy its writable on failure. Keep descriptor lifetime
  // with this attempt so destroying a stream never closes a reused descriptor.
  const output = new Writable({
    write(chunk: Buffer, _encoding, callback) {
      const write = async () => {
        let offset = 0;
        while (offset < chunk.length) {
          const { bytesWritten } = await input.handle.write(
            chunk,
            offset,
            chunk.length - offset,
            position,
          );
          if (bytesWritten === 0) throw new Error("Could not write download staging file.");
          offset += bytesWritten;
          position += bytesWritten;
        }
      };
      void write().then(() => callback(), callback);
    },
  });
  await pipeline(input.body, progressTransform(input.onProgress), output, {
    signal: input.signal,
  });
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
