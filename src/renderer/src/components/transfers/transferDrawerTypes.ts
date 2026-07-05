import type { OperationReport, TransferItem } from "../../../../shared/types.js";

export interface TransferDrawerTransferActions {
  onCancel(id: TransferItem["id"]): void;
  onCopyPath(path: string): void;
  onOpen(path: string): void;
  onReveal(path: string): void;
  onRetry(id: TransferItem["id"]): void;
}

export interface TransferDrawerOperationActions {
  onCancelOperation(id: OperationReport["id"]): void;
  onRetryOperation(id: OperationReport["id"]): void;
}

export interface TransferDrawerProps
  extends TransferDrawerTransferActions, TransferDrawerOperationActions {
  open: boolean;
  transfers: TransferItem[];
  reports: OperationReport[];
  onToggle(): void;
}
