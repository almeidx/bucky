import type { BrowseTabState, RendererSnapshot } from "../../../../shared/types.js";
import { isActiveDialogSource, isActiveDialogSourceInState } from "../../utils/appHelpers.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DialogStateUpdater, DownloadDialogState } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  closeDownloadDialogForSource,
  closeMatchingDownloadDialog,
  staleDownloadSelectionObjectPage,
} from "./downloadStaleGuardState.js";

export interface DownloadStaleGuards {
  closeDownloadDialog(downloadDialog: DownloadDialogState): void;
  closeStaleDownloadDialog(source: DialogSource): boolean;
  closeStaleDownloadDialogFor(downloadDialog: DownloadDialogState): boolean;
  closeStaleDownloadDialogAfterSnapshot(
    downloadDialog: DownloadDialogState,
    snapshot: RendererSnapshot,
  ): boolean;
}

interface DownloadStaleGuardOptions {
  latestActiveTab(): BrowseTabState | undefined;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function createDownloadStaleGuards({
  latestActiveTab,
  setDialog,
  setObjectPage,
}: DownloadStaleGuardOptions): DownloadStaleGuards {
  function closeDownloadDialog(downloadDialog: DownloadDialogState): void {
    setDialog((current) => closeMatchingDownloadDialog(current, downloadDialog));
  }

  function closeStaleDownloadDialog(source: DialogSource): boolean {
    if (isActiveDialogSource(latestActiveTab(), source)) {
      return false;
    }
    setDialog((current) => closeDownloadDialogForSource(current, source));
    showStaleDownloadStatus();
    return true;
  }

  function closeStaleDownloadDialogFor(downloadDialog: DownloadDialogState): boolean {
    if (isActiveDialogSource(latestActiveTab(), downloadDialog.source)) {
      return false;
    }
    closeDownloadDialog(downloadDialog);
    showStaleDownloadStatus();
    return true;
  }

  function closeStaleDownloadDialogAfterSnapshot(
    downloadDialog: DownloadDialogState,
    snapshot: RendererSnapshot,
  ): boolean {
    if (
      isActiveDialogSource(latestActiveTab(), downloadDialog.source) &&
      isActiveDialogSourceInState(snapshot.state, downloadDialog.source)
    ) {
      return false;
    }
    closeDownloadDialog(downloadDialog);
    showStaleDownloadStatus();
    return true;
  }

  function showStaleDownloadStatus(): void {
    setObjectPage(staleDownloadSelectionObjectPage);
  }

  return {
    closeDownloadDialog,
    closeStaleDownloadDialog,
    closeStaleDownloadDialogFor,
    closeStaleDownloadDialogAfterSnapshot,
  };
}
