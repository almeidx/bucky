import { SINGLE_COPY_LIMIT_BYTES } from "../../../../shared/constants.js";
import { createObjectNameError } from "../../../../shared/modelCreateObject.js";
import type { ObjectRow, RenamePlan } from "../../../../shared/types.js";
import type { DialogState } from "../../state/dialogStore.js";

export function singleObjectRenameRow(
  dialog: Extract<DialogState, { kind: "rename" }>,
): ObjectRow | undefined {
  const row = dialog.rows[0];
  return dialog.operation === "move" &&
    dialog.rows.length === 1 &&
    row?.type === "object" &&
    dialog.singleObjectName !== undefined
    ? row
    : undefined;
}

export function singleObjectRenameDefaultName(row: ObjectRow): string {
  return row.key.slice(row.key.lastIndexOf("/") + 1);
}

export function singleObjectRenameNameError(
  dialog: Extract<DialogState, { kind: "rename" }>,
  name: string,
): string | undefined {
  return createObjectNameError(name, dialog.source.prefix, "text-file");
}

export function singleObjectRenameDestinationKey(
  dialog: Extract<DialogState, { kind: "rename" }>,
  row: ObjectRow,
): string {
  const name = dialog.singleObjectName ?? singleObjectRenameDefaultName(row);
  return `${dialog.source.prefix}${name}`;
}

export function singleObjectRenamePlan(
  dialog: Extract<DialogState, { kind: "rename" }>,
  row: ObjectRow,
): RenamePlan {
  const destinationKey = singleObjectRenameDestinationKey(dialog, row);
  return {
    operation: "move",
    sourceBucket: dialog.source.bucket,
    destinationBucket: dialog.destinationBucket || dialog.source.bucket,
    destinationPrefix: dialog.source.prefix,
    remoteConflictPolicy: dialog.remoteConflictPolicy,
    items: [
      {
        sourceKey: row.key,
        destinationKey,
        size: row.size,
        deleteOriginalAfterCopy: true,
      },
    ],
    prefixItems: [],
    requiresMultipartCopy: (row.size ?? 0) > SINGLE_COPY_LIMIT_BYTES,
    warning:
      "S3 rename is copy followed by delete. The original is deleted only after its copy succeeds; partial failure may leave data in both places.",
  };
}
