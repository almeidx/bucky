import { isActiveDialogSource } from "../../../../state/dialogSourceActiveGuards.js";
import { isSameDeleteDialog } from "../../../../state/dialogObjectComparisons.js";
import type { DialogSource } from "../../../../state/dialogSources.js";
import type { ObjectDeleteActions, ObjectDeleteActionsOptions } from "./objectDeleteActionTypes.js";
import {
  closeMatchingDeleteDialog,
  deleteStartFailedStatus,
  isConfirmDeleteDialogSubmittable,
  staleDeleteLocationObjectPage,
} from "./objectDeleteState.js";

export function createConfirmObjectDeleteAction({
  api,
  applyOptimisticDelete,
  latestActiveTab,
  latestDialog,
  setDialog,
  setObjectPage,
}: ObjectDeleteActionsOptions): ObjectDeleteActions["confirmDelete"] {
  function closeStaleDeleteDialog(source: DialogSource, attemptId: number): boolean {
    if (isActiveDialogSource(latestActiveTab(), source)) {
      return false;
    }
    if (isSameDeleteDialog(latestDialog(), attemptId)) {
      setDialog((current) => closeMatchingDeleteDialog(current, attemptId));
      setObjectPage(staleDeleteLocationObjectPage);
    }
    return true;
  }

  return async function confirmDelete(): Promise<void> {
    const dialog = latestDialog();
    if (dialog.kind !== "confirm-delete") {
      return;
    }
    if (closeStaleDeleteDialog(dialog.source, dialog.attemptId)) {
      return;
    }
    if (!isConfirmDeleteDialogSubmittable(dialog)) {
      return;
    }
    const source = dialog.source;
    const attemptId = dialog.attemptId;
    const keys = dialog.keys;
    const prefixes = dialog.prefixes;
    const request = { keys, prefixes };
    setDialog((current) =>
      isSameDeleteAttempt(current, attemptId) ? { ...current, error: undefined } : current,
    );
    try {
      await api.startDelete({
        connectionId: source.connectionId,
        bucket: source.bucket,
        ...request,
      });
      if (closeStaleDeleteDialog(source, attemptId)) {
        return;
      }
      const cleanup = applyOptimisticDelete(source, keys, prefixes);
      setDialog((current) => closeMatchingDeleteDialog(current, attemptId));
      await cleanup;
    } catch (error) {
      if (closeStaleDeleteDialog(source, attemptId)) {
        return;
      }
      const failure = deleteStartFailedStatus(error);
      setDialog((current) =>
        isSameDeleteAttempt(current, attemptId) ? { ...current, error: failure } : current,
      );
    }
  };
}

function isSameDeleteAttempt(
  dialog: ReturnType<ObjectDeleteActionsOptions["latestDialog"]>,
  attemptId: number,
): dialog is Extract<
  ReturnType<ObjectDeleteActionsOptions["latestDialog"]>,
  { kind: "confirm-delete" }
> {
  return dialog.kind === "confirm-delete" && dialog.attemptId === attemptId;
}
