import type { BrowseTabState, ObjectRow, RendererSnapshot } from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  useDownloadActions,
  type DownloadActions,
  type DownloadApi,
} from "./useDownloadActions.js";
import { useUploadActions, type UploadActions, type UploadApi } from "./useUploadActions.js";

interface TransferActionsOptions {
  activeTab?: BrowseTabState;
  api: DownloadApi & UploadApi;
  latestDialog(): DialogState;
  selectedRows: ObjectRow[];
  applyDownloadPreferencesSnapshot(next: RendererSnapshot): void;
  latestActiveTab(): BrowseTabState | undefined;
  setDialog(update: DialogStateUpdater): void;
  setDraggingUpload(update: boolean): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export interface TransferActions extends DownloadActions, UploadActions {}

export function useTransferActions({
  activeTab,
  api,
  latestDialog,
  selectedRows,
  applyDownloadPreferencesSnapshot,
  latestActiveTab,
  setDialog,
  setDraggingUpload,
  setObjectPage,
}: TransferActionsOptions): TransferActions {
  const downloadActions = useDownloadActions({
    activeTab,
    api,
    latestDialog,
    selectedRows,
    applyDownloadPreferencesSnapshot,
    latestActiveTab,
    setDialog,
    setObjectPage,
  });
  const uploadActions = useUploadActions({
    activeTab,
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
