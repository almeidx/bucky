import type { BrowseTabState, ObjectRow, RendererSnapshot } from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import { useRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { createDownloadStaleGuards } from "./downloadStaleGuards.js";
import {
  createDownloadRequestActions,
  type DownloadRequestActions,
  type DownloadRequestApi,
} from "./downloadRequestActions.js";
import {
  useDownloadConfirmationActions,
  type DownloadConfirmationActions,
  type DownloadConfirmationApi,
} from "./useDownloadConfirmationActions.js";
import {
  useDownloadDestinationActions,
  type DownloadDestinationActions,
} from "./useDownloadDestinationActions.js";

export type DownloadApi = DownloadConfirmationApi & DownloadRequestApi;

interface DownloadActionsOptions {
  activeTab?: BrowseTabState;
  api: DownloadApi;
  dialog: DialogState;
  selectedRows: ObjectRow[];
  applyDownloadPreferencesSnapshot(next: RendererSnapshot): void;
  latestActiveTab(): BrowseTabState | undefined;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export interface DownloadActions
  extends DownloadDestinationActions, DownloadConfirmationActions, DownloadRequestActions {}

export function useDownloadActions({
  activeTab,
  api,
  dialog,
  selectedRows,
  applyDownloadPreferencesSnapshot,
  latestActiveTab,
  setDialog,
  setObjectPage,
}: DownloadActionsOptions): DownloadActions {
  const snapshot = useRendererSnapshot();
  const staleGuards = createDownloadStaleGuards({
    latestActiveTab,
    setDialog,
    setObjectPage,
  });
  const { chooseDownloadDestination, chooseDownloadFileDestination } =
    useDownloadDestinationActions({
      api,
      dialog,
      snapshot,
      closeStaleDownloadDialog: staleGuards.closeStaleDownloadDialog,
      setDialog,
      setObjectPage,
    });
  const { confirmDownload } = useDownloadConfirmationActions({
    api,
    dialog,
    snapshot,
    applyDownloadPreferencesSnapshot,
    staleGuards,
    setDialog,
    setObjectPage,
  });
  const { requestDownload } = createDownloadRequestActions({
    activeTab,
    api,
    selectedRows,
    snapshot,
    staleGuards,
    setDialog,
    setObjectPage,
  });

  return {
    chooseDownloadDestination,
    chooseDownloadFileDestination,
    confirmDownload,
    requestDownload,
  };
}
