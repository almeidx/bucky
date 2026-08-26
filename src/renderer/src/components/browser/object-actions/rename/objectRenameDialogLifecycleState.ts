import type { BrowseTabState } from "../../../../../../shared/types.js";
import { userActionErrorMessage } from "../../../../app/state/appErrorState.js";
import { isSameRenameDialogAttempt } from "../../../../state/dialogObjectComparisons.js";
import { isActiveDialogSource } from "../../../../state/dialogSourceActiveGuards.js";
import type { DialogStateUpdater, RenameDialogState } from "../../../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../../../state/objectPageStore.js";

export interface CloseStaleRenameDialogOptions {
  dialog: RenameDialogState;
  latestActiveTab(): BrowseTabState | undefined;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function renameSelectionChangedStatus(dialog: RenameDialogState): string {
  return dialog.operation === "copy"
    ? "Copy selection changed. Select the items again to copy."
    : dialog.singleObjectName === undefined
      ? "Move selection changed. Select the items again to move."
      : "Rename selection changed. Select the items again to rename or move.";
}

export function renameStartFailedStatus(dialog: RenameDialogState, error: unknown): string {
  if (dialog.singleObjectName !== undefined) {
    return `Rename start failed: ${userActionErrorMessage(error)}`;
  }
  return `${dialog.operation === "copy" ? "Copy" : "Move"} could not be queued: ${userActionErrorMessage(error)}`;
}

export function closeMatchingRenameDialog(
  dialog: RenameDialogState,
  setDialog: (update: DialogStateUpdater) => void,
): void {
  setDialog((current) => (isSameRenameDialogAttempt(current, dialog) ? { kind: "none" } : current));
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
    status: renameSelectionChangedStatus(dialog),
  }));
  return true;
}
