import type { BuckyApi } from "../../../../preload/api.js";
import type { OperationReport, TransferItem } from "../../../../shared/types.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";

export type TransferActivityActionApi = Pick<
  BuckyApi,
  | "cancelOperation"
  | "cancelTransfer"
  | "openPath"
  | "retryOperation"
  | "retryTransfer"
  | "revealPath"
>;

export interface TransferActivityClipboard {
  writeText(path: string): Promise<void>;
}

export interface TransferActivityActionsOptions {
  api: TransferActivityActionApi;
  clipboard: TransferActivityClipboard;
  setObjectPage(update: ObjectPageUpdater): void;
}

export interface TransferActivityActions {
  onCancel(id: TransferItem["id"]): void;
  onCancelOperation(id: OperationReport["id"]): void;
  onCopyPath(path: string): void;
  onOpen(path: string): void;
  onReveal(path: string): void;
  onRetry(id: TransferItem["id"]): void;
  onRetryOperation(id: OperationReport["id"]): void;
}
