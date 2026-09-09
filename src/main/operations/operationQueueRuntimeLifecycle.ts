import type { OperationQueueChange } from "./operationQueueRuntime.js";
import { nowIso } from "../../shared/modelDefaults.js";
import type { OperationId, OperationReport, TransferId, TransferItem } from "../../shared/types.js";
import type { Logger } from "../logging/logger.js";
import { cleanupIncompleteDownloadPartFiles } from "./operationQueueCleanup.js";
import type {
  DownloadPartialRegistry,
  DownloadTransferContext,
} from "./operationQueueDownloadRunner.js";
import { isTerminalOperationStatus } from "./operationQueueReportState.js";
import { markTransferCanceled, queuedCancelMessage } from "./operationQueueTransferState.js";

export interface OperationQueueRuntimeLifecycleState {
  transfers: TransferItem[];
  downloadContexts: Map<TransferId, DownloadTransferContext>;
  reports: OperationReport[];
  operationControllers: Map<OperationId, AbortController>;
  abortControllers: Map<TransferId, AbortController>;
  partialRegistry?: DownloadPartialRegistry;
  logger: Logger;
  emit(change?: OperationQueueChange): void;
}

export function cancelRuntimeTransfer(
  state: OperationQueueRuntimeLifecycleState,
  id: TransferId,
): void {
  state.abortControllers.get(id)?.abort();
  const item = state.transfers.find((transfer) => transfer.id === id);
  if (item?.status === "queued") {
    markTransferCanceled(item, queuedCancelMessage(item.kind));
    state.emit();
  } else if (item?.status === "running") {
    item.status = "canceling";
    item.message = "Cancel requested.";
    state.emit();
  }
}

export function cancelRuntimeOperation(
  state: OperationQueueRuntimeLifecycleState,
  id: OperationId,
): void {
  state.operationControllers.get(id)?.abort();
  const report = state.reports.find((item) => item.id === id);
  if (report && !isTerminalOperationStatus(report.status)) {
    report.status = "canceling";
    report.summary = "Cancel requested.";
    report.updatedAt = nowIso();
  }
  for (const transfer of state.transfers.filter((item) => item.operationId === id)) {
    cancelRuntimeTransfer(state, transfer.id);
  }
  state.emit();
}

export async function shutdownRuntimeOperations(
  state: OperationQueueRuntimeLifecycleState,
): Promise<void> {
  for (const id of state.operationControllers.keys()) {
    cancelRuntimeOperation(state, id);
  }
  for (const controller of state.abortControllers.values()) {
    controller.abort();
  }
  await cleanupRuntimeIncompletePartFiles(state);
}

export async function cleanupRuntimeIncompletePartFiles(
  state: OperationQueueRuntimeLifecycleState,
): Promise<number> {
  return cleanupIncompleteDownloadPartFiles({
    transfers: state.transfers,
    downloadContexts: state.downloadContexts,
    partialRegistry: state.partialRegistry,
    logger: state.logger,
  });
}
