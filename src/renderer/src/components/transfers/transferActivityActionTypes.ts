import type { BuckyApi } from "../../../../preload/api.js";
import type { OperationReport, TransferItem } from "../../../../shared/types.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { OperationReportActionResult } from "./transferDrawerTypes.js";

export type TransferRowActionKind = "cancel" | "copy" | "open" | "retry" | "reveal";

export function transferRowActionKey(
  id: TransferItem["id"],
  action: TransferRowActionKind,
): string {
  return `transfer:${id}:${action}`;
}

const TRANSFER_ROW_ACTIONS: readonly TransferRowActionKind[] = [
  "cancel",
  "copy",
  "open",
  "retry",
  "reveal",
];

export function pendingTransferRowAction(
  id: TransferItem["id"],
  pendingActionKeys: ReadonlySet<string>,
): TransferRowActionKind | undefined {
  return TRANSFER_ROW_ACTIONS.find((action) =>
    pendingActionKeys.has(transferRowActionKey(id, action)),
  );
}

export type TransferActivityActionApi = Pick<
  BuckyApi,
  | "exportOperationReport"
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
  onPendingActionsChange?(pendingActionKeys: ReadonlySet<string>): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export interface TransferActivityActions {
  readonly pendingActionKeys: ReadonlySet<string>;
  onCancel(id: TransferItem["id"], failureLabel?: string): Promise<void>;
  onExportOperation(id: OperationReport["id"]): Promise<OperationReportActionResult>;
  onCancelOperation(id: OperationReport["id"]): Promise<OperationReportActionResult>;
  onCopyPath(id: TransferItem["id"], path: string): Promise<void>;
  onOpen(id: TransferItem["id"], path: string): Promise<void>;
  onReveal(id: TransferItem["id"], path: string): Promise<void>;
  onRetry(id: TransferItem["id"], failureLabel?: string): Promise<void>;
  onRetryOperation(id: OperationReport["id"]): Promise<OperationReportActionResult>;
}
