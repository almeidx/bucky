import type { RendererSnapshot } from "../../../../shared/types.js";
import type { DialogState } from "../../state/dialogStore.js";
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
  setObjectPage(update: ObjectPageUpdater): void;
}

export function useDownloadConfirmationActions({
  api,
  dialog,
  snapshot,
  applyDownloadPreferencesSnapshot,
  staleGuards,
  setObjectPage,
}: DownloadConfirmationActionsOptions): DownloadConfirmationActions {
  return createDownloadConfirmationActions({
    api,
    applyDownloadPreferencesSnapshot,
    dialog,
    setObjectPage,
    snapshot,
    staleGuards,
  });
}
