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
  latestDialog(): DialogState;
  latestSnapshot(): RendererSnapshot | undefined;
  applyDownloadPreferencesSnapshot(next: RendererSnapshot): void;
  staleGuards: DownloadStaleGuards;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function createDownloadConfirmationActions({
  api,
  latestDialog,
  latestSnapshot,
  applyDownloadPreferencesSnapshot,
  staleGuards,
  setDialog,
  setObjectPage,
}: DownloadConfirmationActionsOptions): DownloadConfirmationActions {
  async function confirmDownload(): Promise<void> {
    const downloadDialog = latestDialog();
    if (downloadDialog.kind !== "download") {
      return;
    }
    const snapshot = latestSnapshot();
    const destinationResolution = await resolveDownloadConfirmationDestination({
      api,
      dialog: downloadDialog,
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
