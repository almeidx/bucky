import type { RendererSnapshot } from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  createDownloadDestinationActions,
  type DownloadDestinationActions,
  type DownloadDestinationApi,
} from "./downloadDestinationRunner.js";
import type { DownloadStaleGuards } from "./downloadStaleGuards.js";

export type { DownloadDestinationActions, DownloadDestinationApi };

interface DownloadDestinationActionsOptions {
  api: DownloadDestinationApi;
  dialog: DialogState;
  snapshot?: RendererSnapshot;
  closeStaleDownloadDialog: DownloadStaleGuards["closeStaleDownloadDialog"];
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function useDownloadDestinationActions({
  api,
  dialog,
  snapshot,
  closeStaleDownloadDialog,
  setDialog,
  setObjectPage,
}: DownloadDestinationActionsOptions): DownloadDestinationActions {
  return createDownloadDestinationActions({
    api,
    closeStaleDownloadDialog,
    dialog,
    setDialog,
    setObjectPage,
    snapshot,
  });
}
