import {
  downloadDestinationSelectionFailedStatus,
  downloadDirectoryPickerDefault,
  selectedDownloadDirectoryDialog,
} from "./downloadDestinationState.js";
import type { DownloadDestinationActionsOptions } from "./downloadDestinationActionTypes.js";

type DownloadDirectoryDestinationActionOptions = DownloadDestinationActionsOptions;

export function createDownloadDirectoryDestinationAction({
  api,
  dialog,
  snapshot,
  closeStaleDownloadDialog,
  setDialog,
  setObjectPage,
}: DownloadDirectoryDestinationActionOptions): () => Promise<void> {
  return async function chooseDownloadDestination(): Promise<void> {
    if (dialog.kind !== "download") {
      return;
    }
    const source = dialog.source;
    try {
      const destination = await api.chooseDirectory(
        downloadDirectoryPickerDefault(dialog, snapshot?.config.defaultDownloadDirectory),
      );
      if (closeStaleDownloadDialog(source)) {
        return;
      }
      if (destination) {
        setDialog((current) => selectedDownloadDirectoryDialog(current, source, destination));
      }
    } catch (error) {
      if (closeStaleDownloadDialog(source)) {
        return;
      }
      const failure = downloadDestinationSelectionFailedStatus(error);
      setDialog((current) =>
        current.kind === "download" ? { ...current, error: failure } : current,
      );
      setObjectPage((current) => ({
        ...current,
        status: failure,
      }));
    }
  };
}
