import { buildRenamePlan, renamePlanSafetyError } from "../../../../shared/modelRenamePlan.js";
import type { RenamePlan } from "../../../../shared/types.js";
import type { DialogState, RenameDialogState } from "../../state/dialogStore.js";
import {
  singleObjectRenameDestinationKey,
  singleObjectRenameNameError,
  singleObjectRenameRow,
} from "./singleObjectRenameState.js";

export function isRenameDisabled(dialog: Extract<DialogState, { kind: "rename" }>): boolean {
  const singleObject = singleObjectRenameRow(dialog);
  if (singleObject) {
    const nextName = dialog.singleObjectName ?? "";
    return (
      singleObjectRenameNameError(dialog, nextName) !== undefined ||
      ((dialog.destinationBucket || dialog.source.bucket) === dialog.source.bucket &&
        singleObjectRenameDestinationKey(dialog, singleObject) === singleObject.key)
    );
  }
  return Boolean(batchRenameValidationError(dialog));
}

export function batchRenameValidationError(dialog: RenameDialogState): string | undefined {
  const bucketError = renameDestinationBucketError(dialog);
  if (bucketError) {
    return bucketError;
  }
  if (dialog.typedValue && dialog.typed !== dialog.typedValue) {
    return `Type "${dialog.typedValue}" exactly to queue this ${operationName(dialog)}.`;
  }
  return renamePlanSafetyError(batchRenamePlanForDialog(dialog));
}

export function renameDestinationBucketError(dialog: RenameDialogState): string | undefined {
  return dialog.destinationBucket.length > 0 && dialog.destinationBucket.trim().length === 0
    ? `Enter a bucket name or leave the field empty to use ${dialog.source.bucket}.`
    : undefined;
}

export function batchRenameDestinationError(dialog: RenameDialogState): string | undefined {
  if (renameDestinationBucketError(dialog)) {
    return undefined;
  }
  return renamePlanSafetyError(batchRenamePlanForDialog(dialog));
}

export function effectiveRenameDestinationBucket(dialog: RenameDialogState): string {
  return dialog.destinationBucket.trim() || dialog.source.bucket;
}

export function batchRenamePlanForDialog(dialog: RenameDialogState): RenamePlan {
  return buildRenamePlan({
    sourceBucket: dialog.source.bucket,
    destinationBucket: effectiveRenameDestinationBucket(dialog),
    sourcePrefix: dialog.rows.some((row) => row.type === "prefix")
      ? dialog.rows.find((row) => row.type === "prefix")?.key
      : undefined,
    currentPrefix: dialog.source.prefix,
    destinationPrefix: dialog.destinationPrefix,
    operation: dialog.operation,
    remoteConflictPolicy: dialog.remoteConflictPolicy,
    rows: dialog.rows,
  });
}

function operationName(dialog: RenameDialogState): "copy" | "move" {
  return dialog.operation === "copy" ? "copy" : "move";
}
