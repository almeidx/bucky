import {
  downloadDestinationSelectionFailedStatus,
  downloadFilePickerDefault,
  selectedDownloadFileDialog,
} from "./downloadDestinationState.js";
import type { DownloadDestinationActionsOptions } from "./downloadDestinationActionTypes.js";

type DownloadFileDestinationActionOptions = DownloadDestinationActionsOptions;

export function createDownloadFileDestinationAction({
  api,
  closeStaleDownloadDialog,
  latestDialog,
  latestSnapshot,
  setDialog,
  setObjectPage,
}: DownloadFileDestinationActionOptions): () => Promise<void> {
  return async function chooseDownloadFileDestination(): Promise<void> {
    const dialog = latestDialog();
    if (dialog.kind !== "download" || dialog.keys.length !== 1 || dialog.prefixes.length > 0) {
      return;
    }
    const source = dialog.source;
    try {
      const destination = await api.chooseSavePath(
        downloadFilePickerDefault(dialog, latestSnapshot()?.config.defaultDownloadDirectory),
      );
      if (closeStaleDownloadDialog(source)) {
        return;
      }
      if (destination) {
        setDialog((current) => selectedDownloadFileDialog(current, source, destination));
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
