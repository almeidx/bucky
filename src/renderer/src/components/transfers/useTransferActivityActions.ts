import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  createTransferActivityActions,
  type TransferActivityActionApi,
  type TransferActivityActions,
} from "./transferActivityActionRunner.js";

interface TransferActivityActionsOptions {
  api: TransferActivityActionApi;
  setObjectPage(update: ObjectPageUpdater): void;
}

export type { TransferActivityActions };

export function useTransferActivityActions({
  api,
  setObjectPage,
}: TransferActivityActionsOptions): TransferActivityActions {
  return createTransferActivityActions({
    api,
    clipboard: navigator.clipboard,
    setObjectPage,
  });
}
