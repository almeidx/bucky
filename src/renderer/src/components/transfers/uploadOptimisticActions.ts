import type { BrowseTabState } from "../../../../shared/types.js";
import { isActiveDialogSource } from "../../utils/appHelpers.js";
import type { UploadDialogState } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import { optimisticUploadObjectPage, uploadQueuedObjectPage } from "./uploadOptimisticState.js";

export interface ApplyOptimisticUploadOptions {
  uploadDialog: UploadDialogState;
  latestActiveTab(): BrowseTabState | undefined;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function applyOptimisticUpload({
  uploadDialog,
  latestActiveTab,
  setObjectPage,
}: ApplyOptimisticUploadOptions): void {
  const tab = latestActiveTab();
  if (!tab || !isActiveDialogSource(tab, uploadDialog.source)) {
    setObjectPage(uploadQueuedObjectPage);
    return;
  }
  setObjectPage((current) => optimisticUploadObjectPage(current, uploadDialog));
}
