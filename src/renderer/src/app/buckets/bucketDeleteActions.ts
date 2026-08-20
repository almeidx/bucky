import type { BucketSummary } from "../../../../shared/types.js";
import type { ConnectionDialogSource } from "../../state/dialogSources.js";
import type { BucketDeleteActions, BucketDeleteActionsOptions } from "./bucketDeleteActionTypes.js";
import { completeBucketDeleteOperation } from "./bucketDeleteCompletionActions.js";
import { executeBucketDeleteOperation } from "./bucketDeleteOperationActions.js";
import { createBucketDeleteStaleConfirmationActions } from "./bucketDeleteStaleConfirmationActions.js";
import {
  confirmDeleteBucketDialog,
  planBucketDeleteConfirmation,
} from "./bucketDeleteConfirmationState.js";

export type { BucketDeleteActions, BucketDeleteActionsOptions };

export function createBucketDeleteActions(
  options: BucketDeleteActionsOptions,
): BucketDeleteActions {
  function requestDeleteBucket(bucket: BucketSummary, source: ConnectionDialogSource): void {
    options.setDialog(confirmDeleteBucketDialog(bucket, source));
  }

  return {
    confirmDeleteBucket: createConfirmDeleteBucketAction(options),
    requestDeleteBucket,
  };
}

function createConfirmDeleteBucketAction(options: BucketDeleteActionsOptions): () => Promise<void> {
  const { latestActiveTab, latestDialog, latestSnapshot } = options;
  const staleActions = createBucketDeleteStaleConfirmationActions(options);

  return async function confirmDeleteBucket(): Promise<void> {
    const plan = planBucketDeleteConfirmation(latestDialog(), latestActiveTab(), latestSnapshot());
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
      await completeBucketDeleteOperation(plan, options);
    }
  };
}
