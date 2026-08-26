import { userActionErrorMessage } from "../../app/state/appErrorState.js";
import { isSameDownloadDialog } from "../../state/dialogSourceComparisons.js";
import type { DialogState } from "../../state/dialogStore.js";
import type { DownloadDialogState } from "../../state/dialogState.js";
import { suggestedDownloadFilePath } from "./downloadPathHelpers.js";

export function downloadDirectoryPickerDefault(
  dialog: DownloadDialogState,
  defaultDownloadDirectory?: string,
): string | undefined {
  return dialog.destination || defaultDownloadDirectory;
}

export function downloadFilePickerDefault(
  dialog: DownloadDialogState,
  defaultDownloadDirectory?: string,
): string {
  return suggestedDownloadFilePath(
    dialog.destinationKind === "file"
      ? dialog.destination
      : dialog.destination || defaultDownloadDirectory || "",
    dialog.keys[0] ?? "download",
    dialog.destinationKind,
  );
}

export function selectedDownloadDirectoryDialog(
  current: DialogState,
  expected: DownloadDialogState,
  destination: string,
): DialogState {
  return current.kind === "download" && isSameDownloadDialog(current, expected)
    ? { ...current, destination, destinationKind: "directory", error: undefined }
    : current;
}

export function selectedDownloadFileDialog(
  current: DialogState,
  expected: DownloadDialogState,
  destination: string,
): DialogState {
  return current.kind === "download" && isSameDownloadDialog(current, expected)
    ? {
        ...current,
        destination,
        destinationKind: "file",
        error: undefined,
        rememberDefault: false,
      }
    : current;
}

export function failedDownloadDialog(
  current: DialogState,
  expected: DownloadDialogState,
  error: string,
): DialogState {
  return isSameDownloadDialog(current, expected) ? { ...expected, error } : current;
}

export function downloadDestinationSelectionFailedStatus(error: unknown): string {
  return `Download destination selection failed: ${userActionErrorMessage(error)}`;
}
