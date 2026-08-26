import type { ObjectRow, RemoteCopyMode, RemoteConflictPolicy } from "../../../shared/types.js";
import type { DialogSource } from "./dialogSources.js";
import type { DialogState, MetadataDialogState } from "./dialogState.js";
import { isSameDialogSource } from "./dialogSourceBaseComparisons.js";
import {
  areMetadataDialogValuesEqual,
  areObjectRowsEqual,
  areStringArraysEqual,
  areStringRecordsEqual,
} from "./dialogValueComparisons.js";

export function isSameDeleteDialog(
  dialog: DialogState,
  source: DialogSource,
  keys: string[],
  prefixes: string[],
): boolean {
  return (
    dialog.kind === "confirm-delete" &&
    isSameDialogSource(dialog.source, source) &&
    areStringArraysEqual(dialog.keys, keys) &&
    areStringArraysEqual(dialog.prefixes, prefixes)
  );
}

export function isSameRenameDialog(
  dialog: DialogState,
  source: DialogSource,
  rows: ObjectRow[],
  destinationBucket: string,
  destinationPrefix: string,
  operation: RemoteCopyMode,
  remoteConflictPolicy: RemoteConflictPolicy,
  singleObjectName?: string,
): boolean {
  return (
    dialog.kind === "rename" &&
    isSameDialogSource(dialog.source, source) &&
    areObjectRowsEqual(dialog.rows, rows) &&
    dialog.destinationBucket === destinationBucket &&
    dialog.destinationPrefix === destinationPrefix &&
    dialog.operation === operation &&
    dialog.remoteConflictPolicy === remoteConflictPolicy &&
    dialog.singleObjectName === singleObjectName
  );
}

export function isSameRenameDialogAttempt(
  dialog: DialogState,
  expected: Extract<DialogState, { kind: "rename" }>,
): dialog is Extract<DialogState, { kind: "rename" }> {
  return (
    dialog.kind === "rename" &&
    dialog.attemptId === expected.attemptId &&
    isSameRenameDialog(
      dialog,
      expected.source,
      expected.rows,
      expected.destinationBucket,
      expected.destinationPrefix,
      expected.operation,
      expected.remoteConflictPolicy,
      expected.singleObjectName,
    ) &&
    dialog.typed === expected.typed &&
    dialog.typedTarget === expected.typedTarget &&
    dialog.typedValue === expected.typedValue &&
    dialog.requestRevision === expected.requestRevision
  );
}

export function isSameTagsDialog(
  dialog: DialogState,
  source: DialogSource,
  key: string,
  tags: string,
  original: Record<string, string>,
): boolean {
  return (
    dialog.kind === "tags" &&
    isSameDialogSource(dialog.source, source) &&
    dialog.key === key &&
    dialog.tags === tags &&
    areStringRecordsEqual(dialog.original, original)
  );
}

export function isSameMetadataDialog(dialog: DialogState, expected: MetadataDialogState): boolean {
  return (
    dialog.kind === "metadata" &&
    isSameDialogSource(dialog.source, expected.source) &&
    dialog.key === expected.key &&
    dialog.contentType === expected.contentType &&
    dialog.contentDisposition === expected.contentDisposition &&
    dialog.contentEncoding === expected.contentEncoding &&
    dialog.cacheControl === expected.cacheControl &&
    dialog.userMetadata === expected.userMetadata &&
    dialog.storageClass === expected.storageClass &&
    areMetadataDialogValuesEqual(dialog.original, expected.original)
  );
}
