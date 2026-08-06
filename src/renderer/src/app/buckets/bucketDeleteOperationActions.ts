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
    setDialog,
    setObjectPage,
  }: Pick<
    BucketDeleteActionsOptions,
    "api" | "applyConfigSnapshot" | "setDialog" | "setObjectPage"
  >,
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
    const failure = deleteBucketFailureStatus(
      plan.removePinnedBucket,
      userActionErrorMessage(error),
    );
    setDialog((current) =>
      current.kind === "confirm-delete-bucket" ? { ...current, error: failure } : current,
    );
    setObjectPage((current) => ({
      ...current,
      status: failure,
    }));
    return false;
  }
  return true;
}
