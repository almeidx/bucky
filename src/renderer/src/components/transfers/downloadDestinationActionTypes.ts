import type { BuckyApi } from "../../../../preload/api.js";
import type { RendererSnapshot } from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { DownloadStaleGuards } from "./downloadStaleGuards.js";

export type DownloadDestinationApi = Pick<BuckyApi, "chooseDirectory" | "chooseSavePath">;

export interface DownloadDestinationActions {
  chooseDownloadDestination(): Promise<void>;
  chooseDownloadFileDestination(): Promise<void>;
}

export interface DownloadDestinationActionsOptions {
  api: DownloadDestinationApi;
  closeStaleDownloadDialog: DownloadStaleGuards["closeStaleDownloadDialog"];
  latestDialog(): DialogState;
  latestSnapshot(): RendererSnapshot | undefined;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}
