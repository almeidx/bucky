import type { BucketSummary } from "../../../../shared/types.js";
import { isActiveConnectionDialogSource } from "../../state/dialogSourceActiveGuards.js";
import type { ConnectionDialogSource } from "../../state/dialogSources.js";
import type { BucketDeleteActionsOptions } from "./bucketDeleteActionTypes.js";
import { closeMatchingDeleteBucketDialog } from "./bucketDeleteCleanupState.js";
import { STALE_DELETE_BUCKET_STATUS } from "./bucketDeleteStatusState.js";

type BucketDeleteStaleConfirmationOptions = Pick<
  BucketDeleteActionsOptions,
  "latestActiveTab" | "setDialog" | "setObjectPage"
>;

export interface BucketDeleteStaleConfirmationActions {
  closeDeleteBucketDialogAsStale(bucket: BucketSummary, source: ConnectionDialogSource): void;
  closeStaleDeleteBucketDialog(bucket: BucketSummary, source: ConnectionDialogSource): boolean;
}

export function createBucketDeleteStaleConfirmationActions({
  latestActiveTab,
  setDialog,
  setObjectPage,
}: BucketDeleteStaleConfirmationOptions): BucketDeleteStaleConfirmationActions {
  function closeDeleteBucketDialogAsStale(
    bucket: BucketSummary,
    source: ConnectionDialogSource,
  ): void {
    setDialog((current) => closeMatchingDeleteBucketDialog(current, bucket, source));
    setObjectPage((current) => ({
      ...current,
      status: STALE_DELETE_BUCKET_STATUS,
    }));
  }

  function closeStaleDeleteBucketDialog(
    bucket: BucketSummary,
    source: ConnectionDialogSource,
  ): boolean {
    if (isActiveConnectionDialogSource(latestActiveTab(), source)) {
      return false;
    }
    closeDeleteBucketDialogAsStale(bucket, source);
    return true;
  }

  return { closeDeleteBucketDialogAsStale, closeStaleDeleteBucketDialog };
}
