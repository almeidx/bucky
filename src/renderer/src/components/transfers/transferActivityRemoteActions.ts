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
import type { TransferActivityActionLabel } from "./transferActivityActionState.js";

interface TransferActivityRemoteActionOptions {
  api: TransferActivityActionApi;
  runtime: TransferActivityActionRuntime;
  setObjectPage(update: ObjectPageUpdater): void;
}

type TransferActivityRemoteActions = Pick<
  TransferActivityActions,
  "onCancel" | "onCancelOperation" | "onRetry" | "onRetryOperation"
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

  async function cancelOperation(id: OperationReport["id"]): Promise<void> {
    await runRemoteAction(`operation:${id}:cancel`, "object-page", "Cancel operation", () =>
      api.cancelOperation(id),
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

  async function retryOperation(id: OperationReport["id"]): Promise<void> {
    await runRemoteAction(`operation:${id}:retry`, "object-page", "Retry operation", () =>
      api.retryOperation(id),
    );
  }

  return {
    onCancel: cancelTransfer,
    onCancelOperation: cancelOperation,
    onRetry: retryTransfer,
    onRetryOperation: retryOperation,
  };
}
