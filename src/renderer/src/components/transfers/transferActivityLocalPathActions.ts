import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import { runTransferActivityAction } from "./transferActivityActionExecution.js";
import type {
  TransferActivityActionApi,
  TransferActivityActions,
  TransferActivityClipboard,
} from "./transferActivityActionTypes.js";

interface TransferActivityLocalPathActionOptions {
  api: Pick<TransferActivityActionApi, "openPath" | "revealPath">;
  clipboard: TransferActivityClipboard;
  setObjectPage(update: ObjectPageUpdater): void;
}

type TransferActivityLocalPathActions = Pick<
  TransferActivityActions,
  "onCopyPath" | "onOpen" | "onReveal"
>;

export function createTransferActivityLocalPathActions({
  api,
  clipboard,
  setObjectPage,
}: TransferActivityLocalPathActionOptions): TransferActivityLocalPathActions {
  async function copyLocalPath(path: string): Promise<void> {
    await runTransferActivityAction({
      action: () => clipboard.writeText(path),
      label: "Copy local path",
      setObjectPage,
    });
  }

  async function openLocalPath(path: string): Promise<void> {
    await runTransferActivityAction({
      action: () => api.openPath(path),
      label: "Open local path",
      setObjectPage,
    });
  }

  async function revealLocalPath(path: string): Promise<void> {
    await runTransferActivityAction({
      action: () => api.revealPath(path),
      label: "Reveal local path",
      setObjectPage,
    });
  }

  return {
    onCopyPath: (path) => void copyLocalPath(path),
    onOpen: (path) => void openLocalPath(path),
    onReveal: (path) => void revealLocalPath(path),
  };
}
