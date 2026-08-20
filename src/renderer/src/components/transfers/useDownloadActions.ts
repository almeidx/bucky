import type { BrowseTabState, ObjectRow, RendererSnapshot } from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import { getRendererSnapshot } from "../../state/rendererSnapshotStore.js";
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
  latestDialog(): DialogState;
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
  latestDialog,
  selectedRows,
  applyDownloadPreferencesSnapshot,
  latestActiveTab,
  setDialog,
  setObjectPage,
}: DownloadActionsOptions): DownloadActions {
  const staleGuards = createDownloadStaleGuards({
    latestActiveTab,
    setDialog,
    setObjectPage,
  });
  const { chooseDownloadDestination, chooseDownloadFileDestination } =
    useDownloadDestinationActions({
      api,
      closeStaleDownloadDialog: staleGuards.closeStaleDownloadDialog,
      latestDialog,
      latestSnapshot: getRendererSnapshot,
      setDialog,
      setObjectPage,
    });
  const { confirmDownload } = useDownloadConfirmationActions({
    api,
    applyDownloadPreferencesSnapshot,
    latestDialog,
    latestSnapshot: getRendererSnapshot,
    staleGuards,
    setDialog,
    setObjectPage,
  });
  const { requestDownload } = createDownloadRequestActions({
    activeTab,
    api,
    latestSnapshot: getRendererSnapshot,
    selectedRows,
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
