import type { LocalUploadEntry, UploadRequest } from "../../../../shared/types.js";
import { userActionErrorMessage } from "../../app/state/appErrorState.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { UploadDialogState } from "../../state/dialogStore.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";

export const DROPPED_UPLOAD_NO_PATHS_STATUS =
  "Dropped items did not expose local paths for upload.";

export function usableUploadEntries(entries: LocalUploadEntry[]): LocalUploadEntry[] {
  return entries.filter((entry) => entry.path.trim());
}

export function uploadDialogState(
  entries: LocalUploadEntry[],
  source: DialogSource,
): UploadDialogState | undefined {
  const usableEntries = usableUploadEntries(entries);
  if (usableEntries.length === 0) {
    return undefined;
  }
  return {
    kind: "upload",
    entries: usableEntries,
    source,
    prefix: source.prefix,
    conflictPolicy: "overwrite",
  };
}

export function uploadStartRequest(dialog: UploadDialogState): UploadRequest {
  return {
    connectionId: dialog.source.connectionId,
    bucket: dialog.source.bucket,
    prefix: dialog.prefix,
    paths: dialog.entries.map((entry) => entry.path),
    conflictPolicy: dialog.conflictPolicy,
  };
}

export function uploadFileSelectionFailedObjectPage(
  current: ObjectPageState,
  error: unknown,
): ObjectPageState {
  return {
    ...current,
    status: `Upload file selection failed: ${userActionErrorMessage(error)}`,
  };
}

export function uploadStartFailedObjectPage(
  current: ObjectPageState,
  error: unknown,
): ObjectPageState {
  return {
    ...current,
    status: `Upload start failed: ${userActionErrorMessage(error)}`,
  };
}

export function droppedUploadInspectionFailedObjectPage(
  current: ObjectPageState,
  error: unknown,
): ObjectPageState {
  return {
    ...current,
    status: `Dropped upload inspection failed: ${userActionErrorMessage(error)}`,
  };
}

export function droppedUploadNoPathsObjectPage(current: ObjectPageState): ObjectPageState {
  return {
    ...current,
    status: DROPPED_UPLOAD_NO_PATHS_STATUS,
  };
}
