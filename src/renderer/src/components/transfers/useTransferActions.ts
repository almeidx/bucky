import type { BrowseTabState, RendererSnapshot } from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { ActiveObjectSelection } from "../../state/objectSelectionStoreSelectors.js";
import {
  useDownloadActions,
  type DownloadActions,
  type DownloadApi,
} from "./useDownloadActions.js";
import { useUploadActions, type UploadActions, type UploadApi } from "./useUploadActions.js";

interface TransferActionsOptions {
  api: DownloadApi & UploadApi;
  latestDialog(): DialogState;
  latestSelection(): ActiveObjectSelection;
  applyDownloadPreferencesSnapshot(next: RendererSnapshot): void;
  latestActiveTab(): BrowseTabState | undefined;
  setDialog(update: DialogStateUpdater): void;
  setDraggingUpload(update: boolean): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export interface TransferActions extends DownloadActions, UploadActions {}

export function useTransferActions({
  api,
  latestDialog,
  latestSelection,
  applyDownloadPreferencesSnapshot,
  latestActiveTab,
  setDialog,
  setDraggingUpload,
  setObjectPage,
}: TransferActionsOptions): TransferActions {
  const downloadActions = useDownloadActions({
    api,
    latestDialog,
    latestSelection,
    applyDownloadPreferencesSnapshot,
    latestActiveTab,
    setDialog,
    setObjectPage,
  });
  const uploadActions = useUploadActions({
    api,
    latestActiveTab,
    latestDialog,
    setDialog,
    setDraggingUpload,
    setObjectPage,
  });

  return {
    ...downloadActions,
    ...uploadActions,
  };
}
