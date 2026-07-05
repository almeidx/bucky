import type { RendererSnapshot } from "../../../../shared/types.js";
import type { DialogState } from "../../state/dialogStore.js";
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
  setObjectPage(update: ObjectPageUpdater): void;
}

export function createDownloadConfirmationActions({
  api,
  dialog,
  snapshot,
  applyDownloadPreferencesSnapshot,
  staleGuards,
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
      setObjectPage,
      snapshot,
      staleGuards,
    });
  }

  return { confirmDownload };
}
