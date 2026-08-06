import type { BuckyApi } from "../../../../preload/api.js";
import type { RendererSnapshot } from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import { downloadConfirmationPreferencesUpdate } from "./downloadConfirmationPreferencesState.js";
import {
  downloadConfirmationStartFailedStatus,
  downloadConfirmationStartRequest,
} from "./downloadConfirmationState.js";
import type { DownloadStaleGuards } from "./downloadStaleGuards.js";

type DownloadDialogState = Extract<DialogState, { kind: "download" }>;

export type DownloadConfirmationCompletionApi = Pick<
  BuckyApi,
  "setDownloadPreferences" | "startDownload"
>;

interface CompleteDownloadConfirmationOptions {
  api: DownloadConfirmationCompletionApi;
  dialog: DownloadDialogState;
  destination: string;
  snapshot?: RendererSnapshot;
  applyDownloadPreferencesSnapshot(next: RendererSnapshot): void;
  staleGuards: DownloadStaleGuards;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export async function completeDownloadConfirmation({
  api,
  dialog,
  destination,
  snapshot,
  applyDownloadPreferencesSnapshot,
  staleGuards,
  setDialog,
  setObjectPage,
}: CompleteDownloadConfirmationOptions): Promise<void> {
  try {
    const preferencesUpdate = downloadConfirmationPreferencesUpdate({
      alwaysAskDownloadDirectory: snapshot?.config.alwaysAskDownloadDirectory,
      defaultDownloadDirectory: snapshot?.config.defaultDownloadDirectory,
      destination,
      dialog,
    });
    if (preferencesUpdate) {
      const next = await api.setDownloadPreferences(
        preferencesUpdate.defaultDownloadDirectory,
        preferencesUpdate.alwaysAskDownloadDirectory,
      );
      applyDownloadPreferencesSnapshot(next);
      if (staleGuards.closeStaleDownloadDialogAfterSnapshot(dialog, next)) {
        return;
      }
    }
    await api.startDownload(downloadConfirmationStartRequest(dialog, destination));
    staleGuards.closeDownloadDialog(dialog);
  } catch (error) {
    if (staleGuards.closeStaleDownloadDialogFor(dialog)) {
      return;
    }
    const failure = downloadConfirmationStartFailedStatus(error);
    setDialog((current) =>
      current.kind === "download" ? { ...current, error: failure } : current,
    );
    setObjectPage((current) => ({
      ...current,
      status: failure,
    }));
  }
}
