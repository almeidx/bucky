import { userActionErrorMessage } from "../../app/state/appErrorState.js";
import { isSameDialogSource } from "../../state/dialogSourceBaseComparisons.js";
import type { DialogSource } from "../../state/dialogSources.js";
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
  source: DialogSource,
  destination: string,
): DialogState {
  return current.kind === "download" && isSameDialogSource(current.source, source)
    ? { ...current, destination, destinationKind: "directory", error: undefined }
    : current;
}

export function selectedDownloadFileDialog(
  current: DialogState,
  source: DialogSource,
  destination: string,
): DialogState {
  return current.kind === "download" && isSameDialogSource(current.source, source)
    ? {
        ...current,
        destination,
        destinationKind: "file",
        error: undefined,
        rememberDefault: false,
      }
    : current;
}

export function downloadDestinationSelectionFailedStatus(error: unknown): string {
  return `Download destination selection failed: ${userActionErrorMessage(error)}`;
}
