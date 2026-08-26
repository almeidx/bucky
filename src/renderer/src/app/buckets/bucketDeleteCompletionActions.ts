import { toast } from "sonner";
import type { AppState } from "../../../../shared/types.js";
import { userActionErrorMessage } from "../state/appErrorState.js";
import type { BucketDeleteActionsOptions } from "./bucketDeleteActionTypes.js";
import {
  clearedDeletedBucketTabs,
  closeMatchingDeleteBucketDialog,
  removeDeletedBucket,
} from "./bucketDeleteCleanupState.js";
import { deletedBucketPinRemovalRequest } from "./bucketDeletePinnedState.js";
import {
  deletedBucketCleanupFailureStatus,
  deletedBucketObjectPage,
  deletedBucketStatus,
} from "./bucketDeleteStatusState.js";
import type { ConfirmedBucketDeletePlan } from "./bucketDeleteOperationActions.js";

export async function completeBucketDeleteOperation(
  plan: ConfirmedBucketDeletePlan,
  {
    api,
    applyConfigSnapshot,
    applySnapshot,
    cleanupActions,
    closeContextMenus,
    focusActions,
    invalidateBucketListRequest,
    latestActiveTab,
    latestSnapshot,
    setBucketListNotice,
    setBuckets,
    setDialog,
    setObjectPage,
    setPreview,
  }: BucketDeleteActionsOptions,
): Promise<void> {
  const { bucket, source } = plan;
  const completionSnapshot = latestSnapshot();
  const activeAtCompletion = latestActiveTab();
  const activeConnectionMatches = activeAtCompletion?.connectionId === source.connectionId;
  const activeBucketMatches = activeConnectionMatches && activeAtCompletion?.bucket === bucket.name;
  const tabsToClear = clearedDeletedBucketTabs(
    completionSnapshot?.state.tabs ?? [],
    source,
    bucket.name,
  );
  const failures: string[] = [];

  if (plan.kind === "delete-provider") {
    const pinUpdate = deletedBucketPinRemovalRequest(completionSnapshot, source, bucket.name);
    if (pinUpdate) {
      try {
        applyConfigSnapshot(await api.updateConnection(pinUpdate));
      } catch (error) {
        failures.push(`Removing the saved pin failed: ${userActionErrorMessage(error)}.`);
      }
    }
  }

  let latestState: AppState | undefined;
  let tabFailureCount = 0;
  let tabFailureMessage: string | undefined;
  for (const nextTab of tabsToClear) {
    try {
      latestState = await api.updateTab(nextTab);
    } catch (error) {
      tabFailureCount += 1;
      tabFailureMessage ??= userActionErrorMessage(error);
    }
  }
  if (tabFailureCount > 0) {
    failures.push(
      `Clearing ${tabFailureCount} saved ${tabFailureCount === 1 ? "tab" : "tabs"} failed: ${tabFailureMessage}.`,
    );
  }
  if (latestState) {
    const currentSnapshot = latestSnapshot();
    if (currentSnapshot) {
      applySnapshot({ ...currentSnapshot, state: latestState });
    }
  }

  setDialog((current) => closeMatchingDeleteBucketDialog(current, bucket, source));
  if (activeConnectionMatches) {
    if (plan.kind === "delete-provider") {
      invalidateBucketListRequest();
    }
    setBuckets((current) => removeDeletedBucket(current, bucket.name));
    setBucketListNotice(undefined);
  }

  const status = failures.length
    ? deletedBucketCleanupFailureStatus(plan.removePinnedBucket, bucket.name, failures)
    : deletedBucketStatus(plan.removePinnedBucket, bucket.name);

  if (activeBucketMatches) {
    cleanupActions.clearInspectorDetails();
    setPreview(undefined);
    focusActions.setSelectedIndexAnchor(undefined);
    focusActions.setFocusedRowId(undefined);
    focusActions.setNavigationRowId(undefined);
    closeContextMenus();
    setObjectPage(
      failures.length
        ? {
            ...deletedBucketObjectPage(plan.removePinnedBucket, bucket.name),
            status: `${status} Choose a bucket.`,
          }
        : deletedBucketObjectPage(plan.removePinnedBucket, bucket.name),
    );
    return;
  }

  if (activeConnectionMatches) {
    setObjectPage((current) => ({ ...current, status }));
    return;
  }

  if (failures.length) {
    toast.error(status);
  } else {
    toast.success(status);
  }
}
