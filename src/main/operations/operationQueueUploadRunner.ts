import type { OperationQueueChange } from "./operationQueueRuntime.js";
import { createReadStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import type { TransferId, TransferItem, UploadRequest } from "../../shared/types.js";
import { resolveRemoteUploadTarget } from "./operationQueueRemoteTargets.js";
import { progressTransform } from "./operationQueueTransferBodyStreams.js";
import type { UploadPlanItem } from "./operationQueueUploadDiscovery.js";
import {
  completeCanceledTransfer,
  completeSkippedTransfer,
} from "./operationQueueTransferState.js";
import {
  addUploadTransferProgress,
  completeSucceededUploadTransfer,
  failUploadTransfer,
  startUploadTransfer,
} from "./operationQueueUploadTransferState.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

export interface UploadTransferHost {
  adapter: Pick<S3Adapter, "headObject" | "putObject">;
  setAbortController(id: TransferId, controller: AbortController): void;
  deleteAbortController(id: TransferId): void;
  emit(change?: OperationQueueChange): void;
}

export async function runUploadTransfer(
  host: UploadTransferHost,
  input: {
    transfer: TransferItem;
    request: UploadRequest;
    item: UploadPlanItem;
    operationSignal: AbortSignal;
    onProgress?: () => void;
  },
): Promise<void> {
  const { transfer, request, item, operationSignal, onProgress } = input;
  const controller = new AbortController();
  const signal = AbortSignal.any([controller.signal, operationSignal]);
  // Preserve the first observed failure or user cancellation across asynchronous cleanup.
  const terminal: { outcome?: { status: "canceled" } | { status: "failed"; error: unknown } } = {};
  const recordCancellation = () => {
    terminal.outcome ??= { status: "canceled" };
  };
  const recordFailure = (error: unknown) => {
    return (terminal.outcome ??= { status: "failed", error });
  };
  signal.addEventListener("abort", recordCancellation, { once: true });
  if (signal.aborted) {
    recordCancellation();
  }
  host.setAbortController(transfer.id, controller);
  try {
    signal.throwIfAborted();
    startUploadTransfer(transfer, item.size);
    host.emit();
    const conflict = await resolveRemoteUploadTarget(host.adapter, request, item.key, signal);
    signal.throwIfAborted();
    if (conflict.status === "skip") {
      completeSkippedTransfer(transfer, conflict.message);
      host.emit();
      return;
    }
    if (conflict.status === "cancel") {
      completeCanceledTransfer(transfer, conflict.message);
      host.emit();
      return;
    }
    // Cleanup aborts must not turn a source/provider failure into user cancellation.
    const cleanupController = new AbortController();
    const uploadSignal = AbortSignal.any([signal, cleanupController.signal]);
    const source = createReadStream(item.path);
    const body = progressTransform((bytes) => {
      addUploadTransferProgress(transfer, bytes);
      onProgress?.();
      host.emit("progress");
    });
    // A pipeline can observe a stream error before its close handlers let it reject.
    source.on("error", recordFailure);
    body.on("error", recordFailure);
    const streaming = pipeline(source, body, { signal: uploadSignal }).catch((error: unknown) => {
      recordFailure(error);
      throw error;
    });
    const uploading = Promise.resolve()
      .then(() =>
        host.adapter.putObject({
          connectionId: request.connectionId,
          bucket: request.bucket,
          key: item.key,
          body,
          size: item.size,
          abortSignal: uploadSignal,
        }),
      )
      .catch((error: unknown) => {
        recordFailure(error);
        throw error;
      });
    try {
      await Promise.all([streaming, uploading]);
    } catch (error) {
      cleanupController.abort(
        terminal.outcome?.status === "failed" ? terminal.outcome.error : error,
      );
      // Keep the initiating error, and wait for both the file and request to close.
      await Promise.allSettled([streaming, uploading]);
      throw error;
    } finally {
      source.off("error", recordFailure);
      body.off("error", recordFailure);
      source.destroy();
      body.destroy();
    }
    signal.throwIfAborted();
    completeSucceededUploadTransfer(transfer, item.size);
    host.emit();
  } catch (error) {
    const outcome = recordFailure(error);
    if (outcome.status === "canceled") {
      completeCanceledTransfer(transfer);
    } else {
      failUploadTransfer(transfer, outcome.error);
    }
    host.emit();
  } finally {
    signal.removeEventListener("abort", recordCancellation);
    host.deleteAbortController(transfer.id);
  }
}
