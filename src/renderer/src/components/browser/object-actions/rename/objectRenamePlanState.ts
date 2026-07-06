import { buildRenamePlan } from "../../../../../../shared/model.js";
import type { ObjectRow, RenamePlan } from "../../../../../../shared/types.js";
import type { RenameDialogState } from "../../../../state/dialogStore.js";
import {
  singleObjectRenamePlan,
  singleObjectRenameRow,
} from "../../../dialogs/singleObjectRenameState.js";

export interface ObjectRenamePlanResult {
  plan: RenamePlan;
  singleObject?: ObjectRow;
}

export function objectRenamePlanForDialog(dialog: RenameDialogState): ObjectRenamePlanResult {
  const singleObject = singleObjectRenameRow(dialog);
  return {
    singleObject,
    plan:
      (singleObject ? singleObjectRenamePlan(dialog, singleObject) : undefined) ??
      buildRenamePlan({
        sourceBucket: dialog.source.bucket,
        destinationBucket: dialog.destinationBucket || dialog.source.bucket,
        sourcePrefix: dialog.rows.some((row) => row.type === "prefix")
          ? dialog.rows.find((row) => row.type === "prefix")?.key
          : undefined,
        currentPrefix: dialog.source.prefix,
        destinationPrefix: dialog.destinationPrefix,
        operation: dialog.operation,
        remoteConflictPolicy: dialog.remoteConflictPolicy,
        rows: dialog.rows,
      }),
  };
}
