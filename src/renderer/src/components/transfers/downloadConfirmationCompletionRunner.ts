import type { BuckyApi } from "../../../../preload/api.js";
import type { RendererSnapshot } from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { DownloadAttemptState } from "../../state/requestLifecycleStore.js";
import { downloadConfirmationPreferencesUpdate } from "./downloadConfirmationPreferencesState.js";
import {
  downloadConfirmationPreferenceSaveFailedStatus,
  downloadConfirmationStartFailedStatus,
  downloadConfirmationStartRequest,
} from "./downloadConfirmationState.js";
import { failedDownloadDialog } from "./downloadDestinationState.js";
import type { DownloadStaleGuards } from "./downloadStaleGuards.js";
import { advanceDownloadAttempt } from "./downloadAttemptLifecycle.js";

type DownloadDialogState = Extract<DialogState, { kind: "download" }>;

export type DownloadConfirmationCompletionApi = Pick<
  BuckyApi,
  "setDownloadPreferences" | "startDownload"
>;

interface CompleteDownloadConfirmationOptions {
  api: DownloadConfirmationCompletionApi;
  attempt: DownloadAttemptState;
  dialog: DownloadDialogState;
  destination: string;
  snapshot?: RendererSnapshot;
  applyDownloadPreferencesSnapshot(next: RendererSnapshot): void;
  staleGuards: DownloadStaleGuards;
  setDialog(update: DialogStateUpdater): void;
}

export async function completeDownloadConfirmation({
  api,
  attempt,
  dialog,
  destination,
  snapshot,
  applyDownloadPreferencesSnapshot,
  staleGuards,
  setDialog,
}: CompleteDownloadConfirmationOptions): Promise<void> {
  const preferencesUpdate = downloadConfirmationPreferencesUpdate({
    alwaysAskDownloadDirectory: snapshot?.config.alwaysAskDownloadDirectory,
    defaultDownloadDirectory: snapshot?.config.defaultDownloadDirectory,
    destination,
    dialog,
  });
  if (preferencesUpdate) {
    try {
      advanceDownloadAttempt(attempt, "saving-preferences");
      const next = await api.setDownloadPreferences(
        preferencesUpdate.defaultDownloadDirectory,
        preferencesUpdate.alwaysAskDownloadDirectory,
      );
      applyDownloadPreferencesSnapshot(next);
      if (staleGuards.closeStaleDownloadDialogAfterSnapshot(dialog, next)) {
        return;
      }
    } catch (error) {
      if (staleGuards.closeStaleDownloadDialogFor(dialog)) {
        return;
      }
      const failure = downloadConfirmationPreferenceSaveFailedStatus(error);
      setDialog((current) => failedDownloadDialog(current, dialog, failure));
      return;
    }
  }
  try {
    advanceDownloadAttempt(attempt, "starting");
    await api.startDownload(downloadConfirmationStartRequest(dialog, destination));
    staleGuards.closeDownloadDialog(dialog);
  } catch (error) {
    if (staleGuards.closeStaleDownloadDialogFor(dialog)) {
      return;
    }
    const failure = downloadConfirmationStartFailedStatus(error);
    setDialog((current) => failedDownloadDialog(current, dialog, failure));
  }
}
