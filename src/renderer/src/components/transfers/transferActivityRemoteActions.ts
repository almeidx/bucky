import type { OperationReport, TransferItem } from "../../../../shared/types.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import { runTransferActivityAction } from "./transferActivityActionExecution.js";
import type {
  TransferActivityActionApi,
  TransferActivityActions,
} from "./transferActivityActionTypes.js";
import type { TransferActivityActionLabel } from "./transferActivityActionState.js";

interface TransferActivityRemoteActionOptions {
  api: TransferActivityActionApi;
  setObjectPage(update: ObjectPageUpdater): void;
}

type TransferActivityRemoteActions = Pick<
  TransferActivityActions,
  "onCancel" | "onCancelOperation" | "onRetry" | "onRetryOperation"
>;

export function createTransferActivityRemoteActions({
  api,
  setObjectPage,
}: TransferActivityRemoteActionOptions): TransferActivityRemoteActions {
  const pendingActions = new Set<string>();

  async function runRemoteAction(
    id: string,
    label: TransferActivityActionLabel,
    action: () => Promise<unknown>,
  ): Promise<void> {
    const actionKey = `${label}\u0000${id}`;
    if (pendingActions.has(actionKey)) {
      return;
    }

    pendingActions.add(actionKey);
    try {
      await runTransferActivityAction({ action, label, setObjectPage });
    } finally {
      pendingActions.delete(actionKey);
    }
  }

  async function cancelTransfer(id: TransferItem["id"]): Promise<void> {
    await runRemoteAction(id, "Cancel transfer", () => api.cancelTransfer(id));
  }

  async function cancelOperation(id: OperationReport["id"]): Promise<void> {
    await runRemoteAction(id, "Cancel operation", () => api.cancelOperation(id));
  }

  async function retryTransfer(id: TransferItem["id"]): Promise<void> {
    await runRemoteAction(id, "Retry transfer", () => api.retryTransfer(id));
  }

  async function retryOperation(id: OperationReport["id"]): Promise<void> {
    await runRemoteAction(id, "Retry operation", () => api.retryOperation(id));
  }

  return {
    onCancel: (id) => void cancelTransfer(id),
    onCancelOperation: (id) => void cancelOperation(id),
    onRetry: (id) => void retryTransfer(id),
    onRetryOperation: (id) => void retryOperation(id),
  };
}
