import type { RendererSnapshot } from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  createDownloadConfirmationActions,
  type DownloadConfirmationActions,
  type DownloadConfirmationApi,
} from "./downloadConfirmationRunner.js";
import type { DownloadStaleGuards } from "./downloadStaleGuards.js";

export type { DownloadConfirmationActions, DownloadConfirmationApi };

interface DownloadConfirmationActionsOptions {
  api: DownloadConfirmationApi;
  dialog: DialogState;
  snapshot?: RendererSnapshot;
  applyDownloadPreferencesSnapshot(next: RendererSnapshot): void;
  staleGuards: DownloadStaleGuards;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function useDownloadConfirmationActions({
  api,
  dialog,
  snapshot,
  applyDownloadPreferencesSnapshot,
  staleGuards,
  setDialog,
  setObjectPage,
}: DownloadConfirmationActionsOptions): DownloadConfirmationActions {
  return createDownloadConfirmationActions({
    api,
    applyDownloadPreferencesSnapshot,
    dialog,
    setDialog,
    setObjectPage,
    snapshot,
    staleGuards,
  });
}
