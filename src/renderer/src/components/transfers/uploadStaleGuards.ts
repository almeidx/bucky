import type { BrowseTabState } from "../../../../shared/types.js";
import { isActiveDialogSource } from "../../state/dialogSourceActiveGuards.js";
import { isSameDialogSource } from "../../state/dialogSourceBaseComparisons.js";
import { isSameUploadDialog } from "../../state/dialogSourceComparisons.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DialogStateUpdater, UploadDialogState } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";

export const STALE_UPLOAD_TARGET_STATUS =
  "Upload target changed. Choose the files or folders again to upload.";

export interface UploadStaleGuardOptions {
  latestActiveTab(): BrowseTabState | undefined;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export interface UploadStaleGuards {
  closeStaleUploadDialog(source: DialogSource): boolean;
  closeStaleUploadDialogFor(uploadDialog: UploadDialogState): boolean;
}

export function createUploadStaleGuards({
  latestActiveTab,
  setDialog,
  setObjectPage,
}: UploadStaleGuardOptions): UploadStaleGuards {
  function closeStaleUploadDialog(source: DialogSource): boolean {
    if (isActiveDialogSource(latestActiveTab(), source)) {
      return false;
    }
    setDialog((current) =>
      current.kind === "upload" && isSameDialogSource(current.source, source)
        ? { kind: "none" }
        : current,
    );
    showStaleUploadStatus();
    return true;
  }

  function closeStaleUploadDialogFor(uploadDialog: UploadDialogState): boolean {
    if (isActiveDialogSource(latestActiveTab(), uploadDialog.source)) {
      return false;
    }
    setDialog((current) =>
      isSameUploadDialog(current, uploadDialog) ? { kind: "none" } : current,
    );
    showStaleUploadStatus();
    return true;
  }

  function showStaleUploadStatus(): void {
    setObjectPage((current) => ({
      ...current,
      status: STALE_UPLOAD_TARGET_STATUS,
    }));
  }

  return {
    closeStaleUploadDialog,
    closeStaleUploadDialogFor,
  };
}

export function closeStaleUploadDialog(
  source: DialogSource,
  options: UploadStaleGuardOptions,
): boolean {
  return createUploadStaleGuards(options).closeStaleUploadDialog(source);
}

export function closeStaleUploadDialogFor(
  uploadDialog: UploadDialogState,
  options: UploadStaleGuardOptions,
): boolean {
  return createUploadStaleGuards(options).closeStaleUploadDialogFor(uploadDialog);
}
