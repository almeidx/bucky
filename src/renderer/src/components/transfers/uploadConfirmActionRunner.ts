import type { BuckyApi } from "../../../../preload/api.js";
import { formatCount } from "../../../../shared/modelFormatting.js";
import type { BrowseTabState } from "../../../../shared/types.js";
import type {
  DialogState,
  DialogStateUpdater,
  UploadDialogState,
} from "../../state/dialogStore.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import { userActionErrorMessage } from "../../app/state/appErrorState.js";
import { isActiveDialogSource } from "../../state/dialogSourceActiveGuards.js";
import { isSameUploadDialog } from "../../state/dialogSourceComparisons.js";
import { optimisticUploadRows, uploadDestinationCollisions } from "./uploadPathHelpers.js";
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
  if (uploadDestinationCollisions(dialog.entries, dialog.prefix).length > 0) {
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

export interface ApplyOptimisticUploadOptions {
  uploadDialog: UploadDialogState;
  latestActiveTab(): BrowseTabState | undefined;
  setObjectPage(update: ObjectPageUpdater): void;
}

function applyOptimisticUpload({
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

export const UPLOAD_QUEUED_STATUS = "Upload queued.";

export function optimisticUploadLoadedRowsStatus(addedCount: number): string {
  if (addedCount <= 0) {
    return UPLOAD_QUEUED_STATUS;
  }
  return `Upload queued; added ${formatCount(addedCount)} loaded ${
    addedCount === 1 ? "row" : "rows"
  }.`;
}

export function uploadQueuedObjectPage(current: ObjectPageState): ObjectPageState {
  return {
    ...current,
    status: UPLOAD_QUEUED_STATUS,
  };
}

export function optimisticUploadObjectPage(
  current: ObjectPageState,
  uploadDialog: UploadDialogState,
): ObjectPageState {
  const uploadedRows = optimisticUploadRows(uploadDialog.entries, uploadDialog.prefix);
  if (uploadedRows.length === 0) {
    return uploadQueuedObjectPage(current);
  }
  const existingIds = new Set(current.rows.map((row) => row.id));
  const newRows = uploadedRows.filter((row) => !existingIds.has(row.id));
  const addedCount = newRows.length;
  return {
    ...current,
    rows: [...current.rows, ...newRows],
    status: optimisticUploadLoadedRowsStatus(addedCount),
  };
}
