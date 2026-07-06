import { userActionErrorMessage } from "../../utils/appHelpers.js";
import type { BucketDeleteActionsOptions } from "./bucketDeleteActionTypes.js";
import type { BucketDeleteConfirmationPlan } from "./bucketDeleteConfirmationState.js";
import { deleteBucketFailureStatus } from "./bucketDeleteState.js";
import type { BucketDeleteStaleConfirmationActions } from "./bucketDeleteStaleConfirmationActions.js";

export type ConfirmedBucketDeletePlan = Exclude<
  BucketDeleteConfirmationPlan,
  { kind: "noop" } | { kind: "stale" }
>;

export async function executeBucketDeleteOperation(
  plan: ConfirmedBucketDeletePlan,
  {
    api,
    applyConfigSnapshot,
    setObjectPage,
  }: Pick<BucketDeleteActionsOptions, "api" | "applyConfigSnapshot" | "setObjectPage">,
  staleActions: BucketDeleteStaleConfirmationActions,
): Promise<boolean> {
  const { bucket, source } = plan;
  try {
    if (plan.kind === "remove-pinned") {
      const next = await api.updateConnection(plan.update);
      applyConfigSnapshot(next);
    } else {
      await api.deleteBucket(source.connectionId, bucket.name);
    }
  } catch (error) {
    if (staleActions.closeStaleDeleteBucketDialog(bucket, source)) {
      return false;
    }
    setObjectPage((current) => ({
      ...current,
      status: deleteBucketFailureStatus(plan.removePinnedBucket, userActionErrorMessage(error)),
    }));
    return false;
  }
  return true;
}
