import type { BrowseTabState, RendererSnapshot } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type {
  DialogState,
  DialogStateUpdater,
  DownloadDialogState,
} from "../../state/dialogStore.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import { isActiveDialogSource } from "../../state/dialogSourceActiveGuards.js";
import { isSameDialogSource } from "../../state/dialogSourceBaseComparisons.js";
import { isSameDownloadDialog } from "../../state/dialogSourceComparisons.js";
import { isActiveDialogSourceInState } from "../../state/dialogSourceStateGuards.js";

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

export const STALE_DOWNLOAD_SELECTION_STATUS =
  "Download selection changed. Select the items again to start a download.";

export function closeMatchingDownloadDialog(
  current: DialogState,
  downloadDialog: DownloadDialogState,
): DialogState {
  return isSameDownloadDialog(current, downloadDialog) ? { kind: "none" } : current;
}

export function closeDownloadDialogForSource(
  current: DialogState,
  source: DialogSource,
): DialogState {
  return current.kind === "download" && isSameDialogSource(current.source, source)
    ? { kind: "none" }
    : current;
}

export function staleDownloadSelectionObjectPage(current: ObjectPageState): ObjectPageState {
  return {
    ...current,
    status: STALE_DOWNLOAD_SELECTION_STATUS,
  };
}
