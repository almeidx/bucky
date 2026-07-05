import type { BucketSummary } from "../../../shared/types.js";
import type { ConnectionDialogSource } from "./dialogSources.js";
import type { DialogState, RegionMismatchDialogState } from "./dialogState.js";
import { areBrowseTabsSameLocation } from "./dialogValueComparisons.js";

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
    dialog.retryPath === expected.retryPath &&
    areBrowseTabsSameLocation(dialog.retryTab, expected.retryTab)
  );
}
