import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState, RendererSnapshot } from "../../../../shared/types.js";
import {
  useTransferActivityActions,
  type TransferActivityActions,
} from "../../components/transfers/useTransferActivityActions.js";
import {
  useTransferActions,
  type TransferActions,
} from "../../components/transfers/useTransferActions.js";
import { useDialogState, type DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import { useActiveObjectSelection } from "../../state/objectSelectionStoreSelectors.js";

interface AppTransferActionsOptions {
  api: BuckyApi;
  setters: {
    setDialog(update: DialogStateUpdater): void;
    setDraggingUpload(update: boolean): void;
    setObjectPage(update: ObjectPageUpdater): void;
  };
  snapshotActions: {
    applyDownloadPreferencesSnapshot(next: RendererSnapshot): void;
    latestActiveTab(): BrowseTabState | undefined;
  };
}

export interface AppTransferActions extends TransferActions {
  activityActions: TransferActivityActions;
}

export function useAppTransferActions({
  api,
  setters,
  snapshotActions,
}: AppTransferActionsOptions): AppTransferActions {
  const { activeTab, selectedRows } = useActiveObjectSelection();
  const dialog = useDialogState();
  const transferActions = useTransferActions({
    activeTab,
    api,
    dialog,
    selectedRows,
    applyDownloadPreferencesSnapshot: snapshotActions.applyDownloadPreferencesSnapshot,
    latestActiveTab: snapshotActions.latestActiveTab,
    setDialog: setters.setDialog,
    setDraggingUpload: setters.setDraggingUpload,
    setObjectPage: setters.setObjectPage,
  });
  const activityActions = useTransferActivityActions({
    api,
    setObjectPage: setters.setObjectPage,
  });

  return {
    ...transferActions,
    activityActions,
  };
}
