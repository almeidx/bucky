import {
  downloadDestinationSelectionFailedStatus,
  downloadFilePickerDefault,
  failedDownloadDialog,
  selectedDownloadFileDialog,
} from "./downloadDestinationState.js";
import type { DownloadDestinationActionsOptions } from "./downloadDestinationActionTypes.js";
import {
  beginDownloadAttempt,
  finishDownloadAttempt,
  restoreDownloadAttemptFocus,
} from "./downloadAttemptLifecycle.js";

const DOWNLOAD_FILE_BUTTON_ID = "download-save-as-file";

type DownloadFileDestinationActionOptions = DownloadDestinationActionsOptions;

export function createDownloadFileDestinationAction({
  api,
  closeStaleDownloadDialog,
  latestDialog,
  latestSnapshot,
  setDialog,
}: DownloadFileDestinationActionOptions): () => Promise<void> {
  return async function chooseDownloadFileDestination(): Promise<void> {
    const dialog = latestDialog();
    if (dialog.kind !== "download" || dialog.keys.length !== 1 || dialog.prefixes.length > 0) {
      return;
    }
    const attempt = beginDownloadAttempt("choosing-file");
    if (!attempt) {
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
        setDialog((current) => selectedDownloadFileDialog(current, dialog, destination));
      }
    } catch (error) {
      if (closeStaleDownloadDialog(source)) {
        return;
      }
      const failure = downloadDestinationSelectionFailedStatus(error);
      setDialog((current) => failedDownloadDialog(current, dialog, failure));
    } finally {
      finishDownloadAttempt(attempt);
      restoreDownloadAttemptFocus(DOWNLOAD_FILE_BUTTON_ID);
    }
  };
}
