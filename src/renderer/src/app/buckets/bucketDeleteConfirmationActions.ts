import type { BucketDeleteActionsOptions } from "./bucketDeleteActionTypes.js";
import { planBucketDeleteConfirmation } from "./bucketDeleteState.js";
import { completeBucketDeleteOperation } from "./bucketDeleteCompletionActions.js";
import { executeBucketDeleteOperation } from "./bucketDeleteOperationActions.js";
import { createBucketDeleteStaleConfirmationActions } from "./bucketDeleteStaleConfirmationActions.js";

export function createConfirmDeleteBucketAction(
  options: BucketDeleteActionsOptions,
): () => Promise<void> {
  const { dialog, latestActiveTab, latestSnapshot } = options;
  const staleActions = createBucketDeleteStaleConfirmationActions(options);

  return async function confirmDeleteBucket(): Promise<void> {
    const plan = planBucketDeleteConfirmation(dialog, latestActiveTab(), latestSnapshot());
    if (plan.kind === "noop") {
      return;
    }
    const { bucket, source } = plan;
    if (plan.kind === "stale") {
      staleActions.closeDeleteBucketDialogAsStale(bucket, source);
      return;
    }
    const deleted = await executeBucketDeleteOperation(plan, options, staleActions);
    if (deleted) {
      await completeBucketDeleteOperation(plan, options, staleActions);
    }
  };
}
