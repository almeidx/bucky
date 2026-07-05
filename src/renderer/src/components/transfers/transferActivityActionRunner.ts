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

export function createTransferActivityActions({
  api,
  clipboard,
  setObjectPage,
}: TransferActivityActionsOptions): TransferActivityActions {
  return {
    ...createTransferActivityRemoteActions({ api, setObjectPage }),
    ...createTransferActivityLocalPathActions({ api, clipboard, setObjectPage }),
  };
}
