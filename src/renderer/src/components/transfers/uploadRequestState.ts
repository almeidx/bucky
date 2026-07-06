import type { UploadRequest } from "../../../../shared/types.js";
import { userActionErrorMessage } from "../../utils/appHelpers.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { UploadDialogState } from "../../state/dialogStore.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";

export const DROPPED_UPLOAD_NO_PATHS_STATUS =
  "Dropped items did not expose local paths for upload.";

export function usableUploadPaths(paths: string[]): string[] {
  return paths.filter((path) => path.trim());
}

export function uploadDialogState(
  paths: string[],
  source: DialogSource,
): UploadDialogState | undefined {
  const usablePaths = usableUploadPaths(paths);
  if (usablePaths.length === 0) {
    return undefined;
  }
  return {
    kind: "upload",
    paths: usablePaths,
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
    paths: dialog.paths,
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
