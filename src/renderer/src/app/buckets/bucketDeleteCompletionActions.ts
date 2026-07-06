import { isActiveConnectionDialogSource, userActionErrorMessage } from "../../utils/appHelpers.js";
import type { BucketDeleteActionsOptions } from "./bucketDeleteActionTypes.js";
import {
  activeBucketClearFailureStatus,
  clearedDeletedBucketTab,
  closeMatchingDeleteBucketDialog,
  deletedBucketObjectPage,
  deletedBucketStatus,
  removeDeletedBucket,
} from "./bucketDeleteState.js";
import type { ConfirmedBucketDeletePlan } from "./bucketDeleteOperationActions.js";
import type { BucketDeleteStaleConfirmationActions } from "./bucketDeleteStaleConfirmationActions.js";

export async function completeBucketDeleteOperation(
  plan: ConfirmedBucketDeletePlan,
  {
    api,
    applySnapshot,
    cleanupActions,
    closeContextMenus,
    focusActions,
    latestActiveTab,
    latestSnapshot,
    setBucketListNotice,
    setBuckets,
    setDialog,
    setObjectPage,
    setPreview,
  }: BucketDeleteActionsOptions,
  staleActions: BucketDeleteStaleConfirmationActions,
): Promise<void> {
  const { bucket, source } = plan;
  if (!isActiveConnectionDialogSource(latestActiveTab(), source)) {
    staleActions.closeStaleDeleteBucketDialog(bucket, source);
    return;
  }
  setDialog((current) => closeMatchingDeleteBucketDialog(current, bucket, source));
  setBuckets((current) => removeDeletedBucket(current, bucket.name));
  setBucketListNotice(undefined);

  const nextTab = clearedDeletedBucketTab(latestActiveTab(), source, bucket.name);
  if (nextTab) {
    try {
      const state = await api.updateTab(nextTab);
      if (isActiveConnectionDialogSource(latestActiveTab(), source)) {
        const currentSnapshot = latestSnapshot();
        if (currentSnapshot) {
          applySnapshot({ ...currentSnapshot, state });
        }
      }
    } catch (error) {
      setObjectPage((current) => ({
        ...current,
        status: activeBucketClearFailureStatus(
          plan.removePinnedBucket,
          userActionErrorMessage(error),
        ),
      }));
      return;
    }
    cleanupActions.clearInspectorDetails();
    setPreview(undefined);
    focusActions.setSelectedIndexAnchor(undefined);
    focusActions.setFocusedRowId(undefined);
    closeContextMenus();
    setObjectPage(deletedBucketObjectPage(plan.removePinnedBucket, bucket.name));
    return;
  }

  setObjectPage((current) => ({
    ...current,
    status: deletedBucketStatus(plan.removePinnedBucket, bucket.name),
  }));
}
