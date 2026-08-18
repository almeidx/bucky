import type { BuckyApi } from "../../../../preload/api.js";
import type { LocalUploadEntry } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import { uploadDialogState, uploadFileSelectionFailedObjectPage } from "./uploadRequestState.js";
import type { UploadStaleGuards } from "./uploadStaleGuards.js";

export type UploadRequestActionApi = Pick<BuckyApi, "chooseUploadPaths">;

interface UploadRequestActionOptions {
  api: UploadRequestActionApi;
  entries?: LocalUploadEntry[];
  source?: DialogSource;
  staleGuards: UploadStaleGuards;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export async function runUploadRequestAction({
  api,
  entries,
  source,
  staleGuards,
  setDialog,
  setObjectPage,
}: UploadRequestActionOptions): Promise<void> {
  if (!source) {
    return;
  }
  let selectedEntries = entries;
  if (!selectedEntries) {
    try {
      selectedEntries = await api.chooseUploadPaths();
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
  const uploadDialog = uploadDialogState(selectedEntries, source);
  if (!uploadDialog) {
    return;
  }
  setDialog(uploadDialog);
}
