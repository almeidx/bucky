import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState } from "../../../../shared/types.js";
import { isSameUploadDialog, userActionErrorMessage } from "../../utils/appHelpers.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import { applyOptimisticUpload } from "./uploadOptimisticActions.js";
import { uploadStartFailedObjectPage, uploadStartRequest } from "./uploadRequestState.js";
import type { UploadStaleGuards } from "./uploadStaleGuards.js";

export type UploadConfirmActionApi = Pick<BuckyApi, "startUpload">;

interface UploadConfirmActionOptions {
  api: UploadConfirmActionApi;
  dialog: DialogState;
  latestActiveTab(): BrowseTabState | undefined;
  staleGuards: UploadStaleGuards;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export async function runUploadConfirmAction({
  api,
  dialog,
  latestActiveTab,
  staleGuards,
  setDialog,
  setObjectPage,
}: UploadConfirmActionOptions): Promise<void> {
  if (dialog.kind !== "upload") {
    return;
  }
  if (staleGuards.closeStaleUploadDialog(dialog.source)) {
    return;
  }
  const uploadDialog = dialog;
  try {
    await api.startUpload(uploadStartRequest(dialog));
    setDialog((current) =>
      isSameUploadDialog(current, uploadDialog) ? { kind: "none" } : current,
    );
    applyOptimisticUpload({ latestActiveTab, setObjectPage, uploadDialog });
  } catch (error) {
    if (staleGuards.closeStaleUploadDialogFor(uploadDialog)) {
      return;
    }
    const failure = `Upload start failed: ${userActionErrorMessage(error)}`;
    setDialog((current) =>
      isSameUploadDialog(current, uploadDialog) ? { ...current, error: failure } : current,
    );
    setObjectPage((current) => uploadStartFailedObjectPage(current, error));
  }
}
