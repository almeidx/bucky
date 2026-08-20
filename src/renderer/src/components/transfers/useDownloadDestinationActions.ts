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
  closeStaleDownloadDialog: DownloadStaleGuards["closeStaleDownloadDialog"];
  latestDialog(): DialogState;
  latestSnapshot(): RendererSnapshot | undefined;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function useDownloadDestinationActions(
  options: DownloadDestinationActionsOptions,
): DownloadDestinationActions {
  return createDownloadDestinationActions(options);
}
