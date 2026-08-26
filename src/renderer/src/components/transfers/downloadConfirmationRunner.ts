import type { RendererSnapshot } from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import {
  completeDownloadConfirmation,
  type DownloadConfirmationCompletionApi,
} from "./downloadConfirmationCompletionRunner.js";
import {
  resolveDownloadConfirmationDestination,
  type DownloadConfirmationDestinationApi,
} from "./downloadConfirmationDestinationResolver.js";
import type { DownloadStaleGuards } from "./downloadStaleGuards.js";
import {
  beginDownloadAttempt,
  DOWNLOAD_START_BUTTON_ID,
  finishDownloadAttempt,
  restoreDownloadAttemptFocus,
} from "./downloadAttemptLifecycle.js";

export type DownloadConfirmationApi = DownloadConfirmationDestinationApi &
  DownloadConfirmationCompletionApi;

export interface DownloadConfirmationActions {
  confirmDownload(): Promise<void>;
}

interface DownloadConfirmationActionsOptions {
  api: DownloadConfirmationApi;
  latestDialog(): DialogState;
  latestSnapshot(): RendererSnapshot | undefined;
  applyDownloadPreferencesSnapshot(next: RendererSnapshot): void;
  staleGuards: DownloadStaleGuards;
  setDialog(update: DialogStateUpdater): void;
}

export function createDownloadConfirmationActions({
  api,
  latestDialog,
  latestSnapshot,
  applyDownloadPreferencesSnapshot,
  staleGuards,
  setDialog,
}: DownloadConfirmationActionsOptions): DownloadConfirmationActions {
  async function confirmDownload(): Promise<void> {
    const downloadDialog = latestDialog();
    if (downloadDialog.kind !== "download") {
      return;
    }
    const attempt = beginDownloadAttempt("starting");
    if (!attempt) {
      return;
    }
    const snapshot = latestSnapshot();
    try {
      const destinationResolution = await resolveDownloadConfirmationDestination({
        api,
        attempt,
        dialog: downloadDialog,
        setDialog,
        snapshot,
        staleGuards,
      });
      if (destinationResolution.kind === "aborted") {
        return;
      }
      await completeDownloadConfirmation({
        api,
        applyDownloadPreferencesSnapshot,
        attempt,
        destination: destinationResolution.destination,
        dialog: downloadDialog,
        setDialog,
        snapshot,
        staleGuards,
      });
    } finally {
      finishDownloadAttempt(attempt);
      restoreDownloadAttemptFocus(DOWNLOAD_START_BUTTON_ID);
    }
  }

  return { confirmDownload };
}
