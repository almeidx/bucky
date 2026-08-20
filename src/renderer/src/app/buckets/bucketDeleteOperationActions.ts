import { normalizedProviderError, userActionErrorMessage } from "../state/appErrorState.js";
import type { BucketDeleteActionsOptions } from "./bucketDeleteActionTypes.js";
import type { BucketDeleteConfirmationPlan } from "./bucketDeleteConfirmationState.js";
import { deleteBucketFailureStatus } from "./bucketDeleteStatusState.js";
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
  }: Pick<BucketDeleteActionsOptions, "api" | "applyConfigSnapshot" | "setDialog">,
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
      bucketDeleteProviderFailureMessage(error),
    );
    setDialog((current) =>
      current.kind === "confirm-delete-bucket" ? { ...current, error: failure } : current,
    );
    return false;
  }
  return true;
}

export function bucketDeleteProviderFailureMessage(error: unknown): string {
  const message = userActionErrorMessage(error);
  const normalizedHint = normalizedProviderError(error)?.hint.trim();
  const recovery = /bucket.?not.?empty|not empty/i.test(message)
    ? "Remove all objects, object versions, and delete markers, then retry."
    : normalizedHint;
  if (!recovery || message.includes(recovery)) {
    return message;
  }
  return `${message} ${recovery}`;
}
