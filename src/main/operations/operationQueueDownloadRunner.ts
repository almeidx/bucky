import type { OperationQueueChange } from "./operationQueueRuntime.js";
import type { DownloadRequest, TransferId, TransferItem } from "../../shared/types.js";
import {
  cleanupTransferPartFile,
  unregisterMissingTransferPartFile,
  type DownloadPartialRegistry,
  type DownloadResumeIdentity,
} from "./operationQueueDownloadPartFiles.js";
import {
  buildDownloadHeadCommand,
  normalizeDownloadObjectHead,
} from "./operationQueueDownloadProviderRequests.js";
import { reserveDownloadTarget } from "./operationQueueDownloadTargets.js";
import {
  completeCanceledTransfer,
  completeSkippedTransfer,
} from "./operationQueueTransferState.js";
import {
  completeSucceededDownloadTransfer,
  failDownloadTransfer,
  recordDownloadTransferDestination,
  recordDownloadTransferHead,
  startDownloadTransfer,
} from "./operationQueueDownloadTransferState.js";
import { writeDownloadTransferFile } from "./operationQueueDownloadTransferFile.js";
import type { OwnedPartialFile } from "../storage/ownedPartialFile.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import { DownloadDirectory, DownloadDirectoryGuard } from "./operationQueueDownloadDirectory.js";

export interface DownloadTransferContext {
  request: DownloadRequest;
  destinationRoot: string;
  stripPrefix: string;
  resumeIdentity?: DownloadResumeIdentity;
  ownedPart?: OwnedPartialFile;
  directory?: DownloadDirectory;
}

export type { DownloadPartialRegistry, DownloadResumeIdentity };

export interface DownloadTransferHost {
  adapter: Pick<S3Adapter, "bundle">;
  partialRegistry?: DownloadPartialRegistry;
  setAbortController(id: TransferId, controller: AbortController): void;
  deleteAbortController(id: TransferId): void;
  emit(change?: OperationQueueChange): void;
}

export async function runDownloadTransfer(
  host: DownloadTransferHost,
  input: {
    transfer: TransferItem;
    context: DownloadTransferContext;
    preferredDestination?: string;
    onProgress?: () => void;
  },
): Promise<void> {
  const { transfer, context, preferredDestination, onProgress } = input;
  const { request, destinationRoot, stripPrefix } = context;
  const controller = new AbortController();
  host.setAbortController(transfer.id, controller);
  let releaseTarget: (() => void) | undefined;
  let acceptedPartFile = false;
  const directoryGuard =
    request.destinationKind === "file"
      ? undefined
      : new DownloadDirectoryGuard((context.directory ??= new DownloadDirectory(destinationRoot)));
  try {
    startDownloadTransfer(transfer);
    host.emit();
    await context.directory?.resolveRoot();
    const { client } = await host.adapter.bundle(request.connectionId, request.bucket);
    const headOutput = await client.send(buildDownloadHeadCommand(request, transfer.key), {
      abortSignal: controller.signal,
    });
    const head = normalizeDownloadObjectHead(headOutput);
    recordDownloadTransferHead(transfer, head.contentLength);
    onProgress?.();
    controller.signal.throwIfAborted();
    const target = await reserveDownloadTarget({
      destinationRoot,
      key: transfer.key,
      stripPrefix,
      policy: request.conflictPolicy,
      destinationKind: request.destinationKind ?? "directory",
      preferredPath: preferredDestination,
      signal: controller.signal,
      directoryGuard,
    });
    if (target.status === "download") releaseTarget = target.release;
    controller.signal.throwIfAborted();
    if (target.status === "skip") {
      if (context.ownedPart) await directoryGuard?.validate(context.ownedPart.path);
      await directoryGuard?.revalidate();
      await cleanupTransferPartFile(host.partialRegistry, context.ownedPart);
      completeSkippedTransfer(transfer, target.message);
      host.emit();
      return;
    }
    if (target.status === "cancel") {
      if (context.ownedPart) await directoryGuard?.validate(context.ownedPart.path);
      await directoryGuard?.revalidate();
      await cleanupTransferPartFile(host.partialRegistry, context.ownedPart);
      completeCanceledTransfer(transfer, target.message);
      host.emit();
      return;
    }
    const finalPath = target.path;
    recordDownloadTransferDestination(transfer, finalPath);
    await writeDownloadTransferFile({
      client,
      request,
      transfer,
      finalPath,
      directoryGuard,
      previousResumeIdentity: context.resumeIdentity,
      ownedPart: context.ownedPart,
      onPartFileAccepted: (ownedPart) => {
        context.ownedPart = ownedPart;
        acceptedPartFile = true;
      },
      head,
      partialRegistry: host.partialRegistry,
      signal: controller.signal,
      onResumeIdentityAccepted: (identity) => {
        context.resumeIdentity = identity;
      },
      onProgress,
      onWriteProgress: () => host.emit("progress"),
    });
    completeSucceededDownloadTransfer(transfer);
    host.emit();
  } catch (error) {
    let canAccessPart = true;
    if (directoryGuard) {
      try {
        await directoryGuard.revalidate();
        if (context.ownedPart) {
          await directoryGuard.validate(context.ownedPart.path);
        }
      } catch {
        // A changed ancestor must not redirect cancellation cleanup either.
        canAccessPart = false;
      }
    }
    if (controller.signal.aborted) {
      completeCanceledTransfer(transfer);
      if (canAccessPart) await cleanupTransferPartFile(host.partialRegistry, context.ownedPart);
    } else {
      failDownloadTransfer(transfer, error);
      if (canAccessPart) {
        if (acceptedPartFile && transfer.bytesDone === 0) {
          await cleanupTransferPartFile(host.partialRegistry, context.ownedPart);
        } else {
          await unregisterMissingTransferPartFile(host.partialRegistry, context.ownedPart);
        }
      }
    }
    host.emit();
  } finally {
    releaseTarget?.();
    host.deleteAbortController(transfer.id);
  }
}
