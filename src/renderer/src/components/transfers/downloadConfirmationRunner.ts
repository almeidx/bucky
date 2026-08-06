import type { RendererSnapshot } from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  completeDownloadConfirmation,
  type DownloadConfirmationCompletionApi,
} from "./downloadConfirmationCompletionRunner.js";
import {
  resolveDownloadConfirmationDestination,
  type DownloadConfirmationDestinationApi,
} from "./downloadConfirmationDestinationResolver.js";
import type { DownloadStaleGuards } from "./downloadStaleGuards.js";

export type DownloadConfirmationApi = DownloadConfirmationDestinationApi &
  DownloadConfirmationCompletionApi;

export interface DownloadConfirmationActions {
  confirmDownload(): Promise<void>;
}

interface DownloadConfirmationActionsOptions {
  api: DownloadConfirmationApi;
  dialog: DialogState;
  snapshot?: RendererSnapshot;
  applyDownloadPreferencesSnapshot(next: RendererSnapshot): void;
  staleGuards: DownloadStaleGuards;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function createDownloadConfirmationActions({
  api,
  dialog,
  snapshot,
  applyDownloadPreferencesSnapshot,
  staleGuards,
  setDialog,
  setObjectPage,
}: DownloadConfirmationActionsOptions): DownloadConfirmationActions {
  async function confirmDownload(): Promise<void> {
    if (dialog.kind !== "download") {
      return;
    }
    const downloadDialog = dialog;
    const destinationResolution = await resolveDownloadConfirmationDestination({
      api,
      dialog,
      setDialog,
      setObjectPage,
      snapshot,
      staleGuards,
    });
    if (destinationResolution.kind === "aborted") {
      return;
    }
    await completeDownloadConfirmation({
      api,
      applyDownloadPreferencesSnapshot,
      destination: destinationResolution.destination,
      dialog: downloadDialog,
      setDialog,
      setObjectPage,
      snapshot,
      staleGuards,
    });
  }

  return { confirmDownload };
}
