import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { TransferItem } from "../../../../shared/types.js";
import {
  runTransferActivityAction,
  type TransferActivityActionRuntime,
} from "./transferActivityActionExecution.js";
import type {
  TransferActivityActionApi,
  TransferActivityActions,
  TransferActivityClipboard,
} from "./transferActivityActionTypes.js";
import { transferRowActionKey } from "./transferActivityActionTypes.js";

interface TransferActivityLocalPathActionOptions {
  api: Pick<TransferActivityActionApi, "openPath" | "revealPath">;
  clipboard: TransferActivityClipboard;
  runtime: TransferActivityActionRuntime;
  setObjectPage(update: ObjectPageUpdater): void;
}

type TransferActivityLocalPathActions = Pick<
  TransferActivityActions,
  "onCopyPath" | "onOpen" | "onReveal"
>;

export function createTransferActivityLocalPathActions({
  api,
  clipboard,
  runtime,
  setObjectPage,
}: TransferActivityLocalPathActionOptions): TransferActivityLocalPathActions {
  async function copyLocalPath(id: TransferItem["id"], path: string): Promise<void> {
    await runTransferActivityAction({
      action: () => clipboard.writeText(path),
      actionKey: transferRowActionKey(id, "copy"),
      failureSurface: "toast",
      label: "Copy local path",
      runtime,
      setObjectPage,
      successMessage: "Local path copied",
    });
  }

  async function openLocalPath(id: TransferItem["id"], path: string): Promise<void> {
    await runTransferActivityAction({
      action: () => api.openPath(path),
      actionKey: transferRowActionKey(id, "open"),
      failureSurface: "toast",
      label: "Open local path",
      runtime,
      setObjectPage,
    });
  }

  async function revealLocalPath(id: TransferItem["id"], path: string): Promise<void> {
    await runTransferActivityAction({
      action: () => api.revealPath(path),
      actionKey: transferRowActionKey(id, "reveal"),
      failureSurface: "toast",
      label: "Reveal local path",
      runtime,
      setObjectPage,
    });
  }

  return {
    onCopyPath: copyLocalPath,
    onOpen: openLocalPath,
    onReveal: revealLocalPath,
  };
}
