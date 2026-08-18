import { formatCount } from "../../../../shared/model.js";
import { mergeRows } from "../../app/state/appCollectionState.js";
import type { UploadDialogState } from "../../state/dialogStore.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import { optimisticUploadRows } from "./uploadPathHelpers.js";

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
  const rows = mergeRows(current.rows, uploadedRows);
  const addedCount = uploadedRows.filter((row) => !existingIds.has(row.id)).length;
  return {
    ...current,
    rows,
    status: optimisticUploadLoadedRowsStatus(addedCount),
  };
}
