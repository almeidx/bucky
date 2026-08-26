import {
  downloadDestinationSelectionFailedStatus,
  downloadDirectoryPickerDefault,
  failedDownloadDialog,
  selectedDownloadDirectoryDialog,
} from "./downloadDestinationState.js";
import type { DownloadDestinationActionsOptions } from "./downloadDestinationActionTypes.js";
import {
  beginDownloadAttempt,
  finishDownloadAttempt,
  restoreDownloadAttemptFocus,
} from "./downloadAttemptLifecycle.js";

const DOWNLOAD_DIRECTORY_BUTTON_ID = "download-browse-directory";

type DownloadDirectoryDestinationActionOptions = DownloadDestinationActionsOptions;

export function createDownloadDirectoryDestinationAction({
  api,
  closeStaleDownloadDialog,
  latestDialog,
  latestSnapshot,
  setDialog,
}: DownloadDirectoryDestinationActionOptions): () => Promise<void> {
  return async function chooseDownloadDestination(): Promise<void> {
    const dialog = latestDialog();
    if (dialog.kind !== "download") {
      return;
    }
    const attempt = beginDownloadAttempt("choosing-directory");
    if (!attempt) {
      return;
    }
    const source = dialog.source;
    try {
      const destination = await api.chooseDirectory(
        downloadDirectoryPickerDefault(dialog, latestSnapshot()?.config.defaultDownloadDirectory),
      );
      if (closeStaleDownloadDialog(source)) {
        return;
      }
      if (destination) {
        setDialog((current) => selectedDownloadDirectoryDialog(current, dialog, destination));
      }
    } catch (error) {
      if (closeStaleDownloadDialog(source)) {
        return;
      }
      const failure = downloadDestinationSelectionFailedStatus(error);
      setDialog((current) => failedDownloadDialog(current, dialog, failure));
    } finally {
      finishDownloadAttempt(attempt);
      restoreDownloadAttemptFocus(DOWNLOAD_DIRECTORY_BUTTON_ID);
    }
  };
}
