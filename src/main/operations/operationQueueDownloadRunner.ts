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
import { resolveDownloadTarget } from "./operationQueueDownloadTargets.js";
import {
  completeCanceledDownloadTransfer,
  completeSkippedDownloadTransfer,
  completeSucceededDownloadTransfer,
  failDownloadTransfer,
  recordDownloadTransferDestination,
  recordDownloadTransferHead,
  startDownloadTransfer,
} from "./operationQueueDownloadTransferState.js";
import { writeDownloadTransferFile } from "./operationQueueDownloadTransferFile.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

export interface DownloadTransferContext {
  request: DownloadRequest;
  destinationRoot: string;
  stripPrefix: string;
  resumeIdentity?: DownloadResumeIdentity;
}

export type { DownloadPartialRegistry, DownloadResumeIdentity };

export interface DownloadTransferHost {
  adapter: Pick<S3Adapter, "bundle">;
  partialRegistry?: DownloadPartialRegistry;
  setAbortController(id: TransferId, controller: AbortController): void;
  deleteAbortController(id: TransferId): void;
  emit(): void;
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
  try {
    startDownloadTransfer(transfer);
    host.emit();
    const { client } = await host.adapter.bundle(request.connectionId, request.bucket);
    const headOutput = await client.send(buildDownloadHeadCommand(request, transfer.key), {
      abortSignal: controller.signal,
    });
    const head = normalizeDownloadObjectHead(headOutput);
    recordDownloadTransferHead(transfer, head.contentLength);
    onProgress?.();
    throwIfAborted(controller.signal);
    const target = await resolveDownloadTarget(
      destinationRoot,
      transfer.key,
      stripPrefix,
      request.conflictPolicy,
      request.destinationKind ?? "directory",
      preferredDestination,
    );
    throwIfAborted(controller.signal);
    if (target.status === "skip") {
      completeSkippedDownloadTransfer(transfer, target.message);
      host.emit();
      return;
    }
    if (target.status === "cancel") {
      completeCanceledDownloadTransfer(transfer, target.message);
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
      previousResumeIdentity: context.resumeIdentity,
      head,
      partialRegistry: host.partialRegistry,
      signal: controller.signal,
      onResumeIdentityAccepted: (identity) => {
        context.resumeIdentity = identity;
      },
      onProgress,
      onWriteProgress: () => host.emit(),
    });
    completeSucceededDownloadTransfer(transfer);
    host.emit();
  } catch (error) {
    if (controller.signal.aborted) {
      completeCanceledDownloadTransfer(transfer);
      await cleanupTransferPartFile(host.partialRegistry, transfer);
    } else {
      failDownloadTransfer(transfer, error);
      await unregisterMissingTransferPartFile(host.partialRegistry, transfer);
    }
    host.emit();
  } finally {
    host.deleteAbortController(transfer.id);
  }
}

function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) {
    throw new Error("Canceled.");
  }
}
