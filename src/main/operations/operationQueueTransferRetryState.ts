import type { OperationId, TransferItem } from "../../shared/types.js";

export function prepareTransferForRetry(transfer: TransferItem, operationId: OperationId): void {
  transfer.operationId = operationId;
  transfer.status = "queued";
  transfer.message = "Retry queued.";
  transfer.error = undefined;
  transfer.startedAt = undefined;
  transfer.completedAt = undefined;
  transfer.bytesDone = 0;
  transfer.bytesTotal = undefined;
}
