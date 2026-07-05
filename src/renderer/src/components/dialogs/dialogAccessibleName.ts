import { isLocalPinnedBucketRemoval } from "./dialogHelpers.js";
import { loadAllDialogTitle } from "./LoadAllDialog.js";
import type { ActiveDialogState } from "./DialogRenderer.types.js";
import { singleObjectRenameRow } from "./singleObjectRenameState.js";

export function dialogAccessibleName(dialog: ActiveDialogState): string {
  switch (dialog.kind) {
    case "connection":
      return dialog.connection ? "Connection" : "New Connection";
    case "confirm-remove-connection":
      return "Remove Connection";
    case "confirm-delete-bucket":
      return isLocalPinnedBucketRemoval(dialog.bucket) ? "Remove Pinned Bucket" : "Delete Bucket";
    case "manual-bucket":
      return "Manual Bucket";
    case "confirm-delete":
      return "Delete";
    case "rename":
      return singleObjectRenameRow(dialog)
        ? "Rename File"
        : dialog.operation === "copy"
          ? "Copy"
          : "Rename / Move";
    case "tags":
      return "Tags";
    case "metadata":
      return "Metadata Rewrite";
    case "presign":
      return "Presigned GET";
    case "download":
      return "Download";
    case "upload":
      return "Upload";
    case "load-all":
      return loadAllDialogTitle(dialog.reason);
    case "row-ceiling":
      return "Row Soft Ceiling";
    case "region-mismatch":
      return "Bucket Region";
  }
}
