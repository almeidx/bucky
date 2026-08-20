import type { BrowseTabState, RendererSnapshot } from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { ActiveObjectSelection } from "../../state/objectSelectionStoreSelectors.js";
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
  api: DownloadApi;
  latestDialog(): DialogState;
  latestSelection(): ActiveObjectSelection;
  applyDownloadPreferencesSnapshot(next: RendererSnapshot): void;
  latestActiveTab(): BrowseTabState | undefined;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export interface DownloadActions
  extends DownloadDestinationActions, DownloadConfirmationActions, DownloadRequestActions {}

export function useDownloadActions({
  api,
  latestDialog,
  latestSelection,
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
    api,
    latestSelection,
    latestSnapshot: getRendererSnapshot,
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
