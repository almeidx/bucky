import { setDialog } from "../../state/dialogStore.js";
import type { AppControllerDomainActionsOptions } from "./appControllerDomainActionTypes.js";
import type { useAppTransferActions } from "../transfers/useAppTransferActions.js";

type TransferActionsOptions = Parameters<typeof useAppTransferActions>[0];

export function buildDomainTransferActionsOptions({
  api,
  store,
}: AppControllerDomainActionsOptions): TransferActionsOptions {
  return {
    api,
    setters: {
      setDialog,
      setDraggingUpload: store.setDraggingUpload,
      setObjectPage: store.setObjectPage,
    },
    snapshotActions: {
      applyDownloadPreferencesSnapshot: store.applyDownloadPreferencesSnapshot,
      latestActiveTab: store.latestActiveTab,
    },
  };
}
