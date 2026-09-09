import type { OperationReport, TransferItem } from "../../../../shared/types.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  runTransferActivityAction,
  type TransferActivityActionRuntime,
} from "./transferActivityActionExecution.js";
import type {
  TransferActivityActionApi,
  TransferActivityActions,
} from "./transferActivityActionTypes.js";
import { transferRowActionKey } from "./transferActivityActionTypes.js";
import {
  transferActivityActionFailedObjectPage,
  transferActivityActionFailedStatus,
  type TransferActivityActionLabel,
} from "./transferActivityActionState.js";
import type { OperationReportActionResult } from "./transferDrawerTypes.js";

interface TransferActivityRemoteActionOptions {
  api: TransferActivityActionApi;
  runtime: TransferActivityActionRuntime;
  setObjectPage(update: ObjectPageUpdater): void;
}

type TransferActivityRemoteActions = Pick<
  TransferActivityActions,
  "onCancel" | "onCancelOperation" | "onExportOperation" | "onRetry" | "onRetryOperation"
>;

export function createTransferActivityRemoteActions({
  api,
  runtime,
  setObjectPage,
}: TransferActivityRemoteActionOptions): TransferActivityRemoteActions {
  async function runRemoteAction(
    actionKey: string,
    failureSurface: "object-page" | "toast",
    label: TransferActivityActionLabel,
    action: () => Promise<unknown>,
    failureLabel?: string,
  ): Promise<void> {
    await runTransferActivityAction({
      action,
      actionKey,
      failureLabel,
      failureSurface,
      label,
      runtime,
      setObjectPage,
    });
  }

  async function cancelTransfer(id: TransferItem["id"], failureLabel?: string): Promise<void> {
    await runRemoteAction(
      transferRowActionKey(id, "cancel"),
      "toast",
      "Cancel transfer",
      () => api.cancelTransfer(id),
      failureLabel,
    );
  }

  async function retryTransfer(id: TransferItem["id"], failureLabel?: string): Promise<void> {
    await runRemoteAction(
      transferRowActionKey(id, "retry"),
      "toast",
      "Retry transfer",
      () => api.retryTransfer(id),
      failureLabel,
    );
  }

  async function runOperationRemoteAction(
    id: OperationReport["id"],
    actionName: "cancel" | "retry" | "export",
    label: "Cancel operation" | "Retry operation" | "Export report",
    action: () => Promise<unknown>,
  ): Promise<OperationReportActionResult> {
    const actionKey = `operation:${id}:${actionName}`;
    if (runtime.pendingActionKeys.has(actionKey)) {
      return {};
    }

    runtime.pendingActionKeys.add(actionKey);
    notifyOperationPendingActions();
    try {
      await action();
      return {};
    } catch (error) {
      setObjectPage((current) => transferActivityActionFailedObjectPage(current, label, error));
      return { failure: transferActivityActionFailedStatus(label, error) };
    } finally {
      runtime.pendingActionKeys.delete(actionKey);
      notifyOperationPendingActions();
    }
  }

  function notifyOperationPendingActions(): void {
    runtime.onPendingActionsChange?.(new Set(runtime.pendingActionKeys));
  }

  return {
    onCancel: cancelTransfer,
    onCancelOperation: (id) =>
      runOperationRemoteAction(id, "cancel", "Cancel operation", () => api.cancelOperation(id)),
    onExportOperation: (id) =>
      runOperationRemoteAction(id, "export", "Export report", () => api.exportOperationReport(id)),
    onRetry: retryTransfer,
    onRetryOperation: (id) =>
      runOperationRemoteAction(id, "retry", "Retry operation", () => api.retryOperation(id)),
  };
}
