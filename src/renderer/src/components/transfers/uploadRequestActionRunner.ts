import type { BuckyApi } from "../../../../preload/api.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import { uploadDialogState, uploadFileSelectionFailedObjectPage } from "./uploadRequestState.js";
import type { UploadStaleGuards } from "./uploadStaleGuards.js";

export type UploadRequestActionApi = Pick<BuckyApi, "chooseUploadPaths">;

interface UploadRequestActionOptions {
  api: UploadRequestActionApi;
  paths?: string[];
  source?: DialogSource;
  staleGuards: UploadStaleGuards;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export async function runUploadRequestAction({
  api,
  paths,
  source,
  staleGuards,
  setDialog,
  setObjectPage,
}: UploadRequestActionOptions): Promise<void> {
  if (!source) {
    return;
  }
  let selectedPaths = paths;
  if (!selectedPaths) {
    try {
      selectedPaths = await api.chooseUploadPaths();
    } catch (error) {
      if (staleGuards.closeStaleUploadDialog(source)) {
        return;
      }
      setObjectPage((current) => uploadFileSelectionFailedObjectPage(current, error));
      return;
    }
  }
  if (staleGuards.closeStaleUploadDialog(source)) {
    return;
  }
  const uploadDialog = uploadDialogState(selectedPaths, source);
  if (!uploadDialog) {
    return;
  }
  setDialog(uploadDialog);
}
