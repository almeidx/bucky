import { createReadStream } from "node:fs";
import type { TransferId, TransferItem, UploadRequest } from "../../shared/types.js";
import { resolveRemoteUploadTarget } from "./operationQueueRemoteTargets.js";
import { progressTransform } from "./operationQueueTransferBodyStreams.js";
import type { UploadPlanItem } from "./operationQueueUploadDiscovery.js";
import {
  addUploadTransferProgress,
  completeCanceledUploadTransfer,
  completeSkippedUploadTransfer,
  completeSucceededUploadTransfer,
  failUploadTransfer,
  startUploadTransfer,
} from "./operationQueueUploadTransferState.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

export interface UploadTransferHost {
  adapter: Pick<S3Adapter, "headObject" | "putObject">;
  setAbortController(id: TransferId, controller: AbortController): void;
  deleteAbortController(id: TransferId): void;
  emit(): void;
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
  host.setAbortController(transfer.id, controller);
  try {
    throwIfAborted(operationSignal);
    startUploadTransfer(transfer, item.size);
    host.emit();
    const conflict = await resolveRemoteUploadTarget(
      host.adapter,
      request,
      item.key,
      controller.signal,
    );
    if (conflict.status === "skip") {
      completeSkippedUploadTransfer(transfer, conflict.message);
      host.emit();
      return;
    }
    if (conflict.status === "cancel") {
      completeCanceledUploadTransfer(transfer, conflict.message);
      host.emit();
      return;
    }
    throwIfAborted(operationSignal);
    await host.adapter.putObject({
      connectionId: request.connectionId,
      bucket: request.bucket,
      key: item.key,
      body: createReadStream(item.path).pipe(
        progressTransform((bytes) => {
          addUploadTransferProgress(transfer, bytes);
          onProgress?.();
          host.emit();
        }),
      ),
      size: item.size,
      abortSignal: controller.signal,
    });
    throwIfAborted(operationSignal);
    completeSucceededUploadTransfer(transfer, item.size);
    host.emit();
  } catch (error) {
    if (controller.signal.aborted || operationSignal.aborted) {
      completeCanceledUploadTransfer(transfer);
    } else {
      failUploadTransfer(transfer, error);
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
