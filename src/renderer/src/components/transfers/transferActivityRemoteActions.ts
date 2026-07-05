import type { OperationReport, TransferItem } from "../../../../shared/types.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import { runTransferActivityAction } from "./transferActivityActionExecution.js";
import type {
  TransferActivityActionApi,
  TransferActivityActions,
} from "./transferActivityActionTypes.js";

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
  async function cancelTransfer(id: TransferItem["id"]): Promise<void> {
    await runTransferActivityAction({
      action: () => api.cancelTransfer(id),
      label: "Cancel transfer",
      setObjectPage,
    });
  }

  async function cancelOperation(id: OperationReport["id"]): Promise<void> {
    await runTransferActivityAction({
      action: () => api.cancelOperation(id),
      label: "Cancel operation",
      setObjectPage,
    });
  }

  async function retryTransfer(id: TransferItem["id"]): Promise<void> {
    await runTransferActivityAction({
      action: () => api.retryTransfer(id),
      label: "Retry transfer",
      setObjectPage,
    });
  }

  async function retryOperation(id: OperationReport["id"]): Promise<void> {
    await runTransferActivityAction({
      action: () => api.retryOperation(id),
      label: "Retry operation",
      setObjectPage,
    });
  }

  return {
    onCancel: (id) => void cancelTransfer(id),
    onCancelOperation: (id) => void cancelOperation(id),
    onRetry: (id) => void retryTransfer(id),
    onRetryOperation: (id) => void retryOperation(id),
  };
}
