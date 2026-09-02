import type { DownloadRequest } from "../../../../shared/types.js";
import { userActionErrorMessage } from "../../app/state/appErrorState.js";
import type { DownloadDialogState } from "../../state/dialogState.js";
export { downloadConfirmationPreferencesUpdate } from "./downloadConfirmationPreferencesState.js";
import { suggestedDownloadFilePath } from "./downloadPathHelpers.js";

export type DownloadConfirmationDestinationIntent =
  | { kind: "selected"; destination: string }
  | { defaultDirectory?: string; kind: "choose-directory" }
  | { defaultPath: string; kind: "choose-file" };

export function downloadConfirmationDestinationIntent(
  dialog: DownloadDialogState,
  defaultDownloadDirectory?: string,
): DownloadConfirmationDestinationIntent {
  const destination = dialog.destination.trim();
  if (destination) {
    return { kind: "selected", destination };
  }
  if (dialog.destinationKind === "file") {
    return {
      defaultPath: suggestedDownloadFilePath(
        defaultDownloadDirectory ?? "",
        dialog.keys[0] ?? "download",
        "directory",
      ),
      kind: "choose-file",
    };
  }
  return { defaultDirectory: defaultDownloadDirectory, kind: "choose-directory" };
}

export function downloadConfirmationStartRequest(
  dialog: DownloadDialogState,
  destination: string,
): DownloadRequest {
  return {
    connectionId: dialog.source.connectionId,
    bucket: dialog.source.bucket,
    keys: dialog.keys,
    prefixes: dialog.prefixes,
    destination,
    destinationKind: dialog.destinationKind,
    pathLayout: dialog.pathLayout,
    conflictPolicy: dialog.conflictPolicy,
  };
}

export function downloadConfirmationDestinationSelectionFailedStatus(error: unknown): string {
  return `Download destination selection failed: ${userActionErrorMessage(error)}`;
}

export function downloadConfirmationStartFailedStatus(error: unknown): string {
  return `Download start failed: ${userActionErrorMessage(error)}`;
}

export function downloadConfirmationPreferenceSaveFailedStatus(error: unknown): string {
  return `Download preference save failed: ${userActionErrorMessage(error)}`;
}
