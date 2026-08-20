import type { BrowseTabState, RemoteCopyMode } from "../../../../../../shared/types.js";
import { userActionErrorMessage } from "../../../../app/state/appErrorState.js";
import { isSameRenameDialog } from "../../../../state/dialogObjectComparisons.js";
import { isActiveDialogSource } from "../../../../state/dialogSourceActiveGuards.js";
import type { DialogStateUpdater, RenameDialogState } from "../../../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../../../state/objectPageStore.js";

export interface CloseStaleRenameDialogOptions {
  dialog: RenameDialogState;
  latestActiveTab(): BrowseTabState | undefined;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function renameSelectionChangedStatus(operation: RemoteCopyMode): string {
  return operation === "copy"
    ? "Copy selection changed. Select the items again to copy."
    : "Rename selection changed. Select the items again to rename or move.";
}

export function renameStartFailedStatus(operation: RemoteCopyMode, error: unknown): string {
  return `${operation === "copy" ? "Copy" : "Rename"} start failed: ${userActionErrorMessage(
    error,
  )}`;
}

export function closeMatchingRenameDialog(
  dialog: RenameDialogState,
  setDialog: (update: DialogStateUpdater) => void,
): void {
  setDialog((current) =>
    isSameRenameDialog(
      current,
      dialog.source,
      dialog.rows,
      dialog.destinationBucket,
      dialog.destinationPrefix,
      dialog.operation,
      dialog.remoteConflictPolicy,
      dialog.singleObjectName,
    )
      ? { kind: "none" }
      : current,
  );
}

export function closeStaleRenameDialog({
  dialog,
  latestActiveTab,
  setDialog,
  setObjectPage,
}: CloseStaleRenameDialogOptions): boolean {
  if (isActiveDialogSource(latestActiveTab(), dialog.source)) {
    return false;
  }
  closeMatchingRenameDialog(dialog, setDialog);
  setObjectPage((current) => ({
    ...current,
    status: renameSelectionChangedStatus(dialog.operation),
  }));
  return true;
}
