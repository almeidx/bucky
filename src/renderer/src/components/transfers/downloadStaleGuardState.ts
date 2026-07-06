import { isSameDialogSource, isSameDownloadDialog } from "../../utils/appHelpers.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DialogState, DownloadDialogState } from "../../state/dialogStore.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";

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
