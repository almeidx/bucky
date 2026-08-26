import { createTransferActivityLocalPathActions } from "./transferActivityLocalPathActions.js";
import { createTransferActivityRemoteActions } from "./transferActivityRemoteActions.js";
import type {
  TransferActivityActions,
  TransferActivityActionsOptions,
} from "./transferActivityActionTypes.js";

export type {
  TransferActivityActionApi,
  TransferActivityActions,
  TransferActivityActionsOptions,
  TransferActivityClipboard,
} from "./transferActivityActionTypes.js";

export function createTransferActivityActions(
  { api, clipboard, onPendingActionsChange, setObjectPage }: TransferActivityActionsOptions,
  pendingActionKeys = new Set<string>(),
): TransferActivityActions {
  const runtime = { onPendingActionsChange, pendingActionKeys };
  return {
    get pendingActionKeys() {
      return runtime.pendingActionKeys;
    },
    ...createTransferActivityRemoteActions({ api, runtime, setObjectPage }),
    ...createTransferActivityLocalPathActions({ api, clipboard, runtime, setObjectPage }),
  };
}
