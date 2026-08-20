import type { BrowseTabState, RendererConnectionMetadata } from "../../../../shared/types.js";
import { userActionErrorMessage } from "../state/appErrorState.js";
import { connectionDialogSourceFromTab } from "../../state/dialogSourceFactories.js";
import { normalizeManualBucketName } from "../../components/dialogs/dialogHelpers.js";
import type { DialogState } from "../../state/dialogStore.js";
import type { ManualBucketDialogOrigin } from "../../state/dialogConnectionState.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import { uniqueStrings } from "../state/appCollectionState.js";

export const STALE_MANUAL_BUCKET_STATUS =
  "Manual bucket context changed. Open the bucket dialog again to continue.";

export interface ManualBucketSavePlan {
  alreadyPinned: boolean;
  bucket: string;
  pinnedBuckets: string[];
}

export function manualBucketDialogState(
  activeTab?: BrowseTabState,
  origin: ManualBucketDialogOrigin = "sidebar",
): Extract<DialogState, { kind: "manual-bucket" }> | undefined {
  const source = connectionDialogSourceFromTab(activeTab);
  return source ? { kind: "manual-bucket", bucket: "", origin, source } : undefined;
}

export function manualBucketSavePlan(
  connection: Pick<RendererConnectionMetadata, "pinnedBuckets">,
  rawBucket: string,
): ManualBucketSavePlan | undefined {
  const bucket = normalizeManualBucketName(rawBucket);
  if (!bucket) {
    return undefined;
  }
  return {
    alreadyPinned: connection.pinnedBuckets.includes(bucket),
    bucket,
    pinnedBuckets: uniqueStrings([...connection.pinnedBuckets, bucket]),
  };
}

export function manualBucketSaveFailedObjectPage(
  current: ObjectPageState,
  error: unknown,
): ObjectPageState {
  return {
    ...current,
    status: `Manual bucket save failed: ${userActionErrorMessage(error)}`,
  };
}

export function manualBucketSavedObjectPage(
  current: ObjectPageState,
  bucket: string,
): ObjectPageState {
  return {
    ...current,
    status: `Pinned bucket ${bucket} for this connection.`,
  };
}

export function staleManualBucketObjectPage(current: ObjectPageState): ObjectPageState {
  return {
    ...current,
    status: STALE_MANUAL_BUCKET_STATUS,
  };
}
