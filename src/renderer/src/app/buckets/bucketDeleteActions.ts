import type { BucketSummary } from "../../../../shared/types.js";
import type { ConnectionDialogSource } from "../../state/dialogSources.js";
import {
  type BucketDeleteActions,
  type BucketDeleteActionsOptions,
} from "./bucketDeleteActionTypes.js";
import { createConfirmDeleteBucketAction } from "./bucketDeleteConfirmationActions.js";
import { confirmDeleteBucketDialog } from "./bucketDeleteState.js";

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
