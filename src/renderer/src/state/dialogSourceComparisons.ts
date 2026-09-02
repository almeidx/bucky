import type { BucketSummary } from "../../../shared/types.js";
import { isSameDialogSource } from "./dialogSourceBaseComparisons.js";
import type { ConnectionDialogSource } from "./dialogSources.js";
import type {
  DialogState,
  DownloadDialogState,
  RegionMismatchDialogState,
  UploadDialogState,
} from "./dialogState.js";
import { areBrowseTabsSameLocation, areStringArraysEqual } from "./dialogValueComparisons.js";
export { isSameDialogSource } from "./dialogSourceBaseComparisons.js";
export {
  isSameDeleteDialog,
  isSameMetadataDialog,
  isSameRenameDialog,
  isSameTagsDialog,
} from "./dialogObjectComparisons.js";

export function isSameDeleteBucketDialog(
  dialog: DialogState,
  bucket: BucketSummary,
  source: ConnectionDialogSource,
): boolean {
  return (
    dialog.kind === "confirm-delete-bucket" &&
    dialog.bucket.name === bucket.name &&
    dialog.source.tabId === source.tabId &&
    dialog.source.connectionId === source.connectionId
  );
}

export function isSameRegionMismatchDialog(
  dialog: DialogState,
  expected: RegionMismatchDialogState,
): boolean {
  return (
    dialog.kind === "region-mismatch" &&
    dialog.connectionId === expected.connectionId &&
    dialog.bucket === expected.bucket &&
    dialog.currentRegion === expected.currentRegion &&
    dialog.correctRegion === expected.correctRegion &&
    dialog.feedbackTarget === expected.feedbackTarget &&
    dialog.retryPath === expected.retryPath &&
    areBrowseTabsSameLocation(dialog.retryTab, expected.retryTab)
  );
}

export function isSameDownloadDialog(dialog: DialogState, expected: DownloadDialogState): boolean {
  return (
    dialog.kind === "download" &&
    isSameDialogSource(dialog.source, expected.source) &&
    areStringArraysEqual(dialog.keys, expected.keys) &&
    areStringArraysEqual(dialog.prefixes, expected.prefixes) &&
    dialog.destination === expected.destination &&
    dialog.destinationKind === expected.destinationKind &&
    dialog.pathLayout === expected.pathLayout &&
    dialog.conflictPolicy === expected.conflictPolicy &&
    dialog.rememberDefault === expected.rememberDefault &&
    dialog.alwaysAsk === expected.alwaysAsk
  );
}

export function isSameUploadDialog(dialog: DialogState, expected: UploadDialogState): boolean {
  return (
    dialog.kind === "upload" &&
    isSameDialogSource(dialog.source, expected.source) &&
    dialog.entries.length === expected.entries.length &&
    dialog.entries.every(
      (entry, index) =>
        entry.path === expected.entries[index]?.path &&
        entry.kind === expected.entries[index]?.kind,
    ) &&
    dialog.prefix === expected.prefix &&
    dialog.conflictPolicy === expected.conflictPolicy
  );
}
