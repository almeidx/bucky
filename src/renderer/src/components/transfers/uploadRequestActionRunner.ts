import type { BuckyApi } from "../../../../preload/api.js";
import type { LocalUploadEntry } from "../../../../shared/types.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import { uploadDialogState, uploadFileSelectionFailedObjectPage } from "./uploadRequestState.js";
import type { UploadRequestSequence, UploadRequestTicket } from "./uploadRequestSequence.js";
import type { UploadStaleGuards } from "./uploadStaleGuards.js";

export type UploadRequestActionApi = Pick<BuckyApi, "chooseUploadPaths">;

interface UploadRequestActionOptions {
  api: UploadRequestActionApi;
  entries?: LocalUploadEntry[];
  request: UploadRequestTicket;
  requestSequence: UploadRequestSequence;
  staleGuards: UploadStaleGuards;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export async function runUploadRequestAction({
  api,
  entries,
  request,
  requestSequence,
  staleGuards,
  setDialog,
  setObjectPage,
}: UploadRequestActionOptions): Promise<void> {
  const { source } = request;
  let selectedEntries = entries;
  if (!selectedEntries) {
    try {
      selectedEntries = await api.chooseUploadPaths();
    } catch (error) {
      if (!requestSequence.isLatest(request)) {
        return;
      }
      if (staleGuards.closeStaleUploadDialog(source)) {
        return;
      }
      setObjectPage((current) => uploadFileSelectionFailedObjectPage(current, error));
      return;
    }
  }
  if (!requestSequence.isLatest(request)) {
    return;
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
