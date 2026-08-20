import { isActiveDialogSource } from "../../../../state/dialogSourceActiveGuards.js";
import type { DialogSource } from "../../../../state/dialogSources.js";
import type { ObjectDeleteActions, ObjectDeleteActionsOptions } from "./objectDeleteActionTypes.js";
import {
  closeMatchingDeleteDialog,
  deleteStartFailedStatus,
  isConfirmDeleteDialogSubmittable,
  staleDeleteSelectionObjectPage,
} from "./objectDeleteState.js";

export function createConfirmObjectDeleteAction({
  api,
  applyOptimisticDelete,
  latestActiveTab,
  latestDialog,
  setDialog,
  setObjectPage,
}: ObjectDeleteActionsOptions): ObjectDeleteActions["confirmDelete"] {
  function closeStaleDeleteDialog(
    source: DialogSource,
    keys: string[],
    prefixes: string[],
  ): boolean {
    const request = { keys, prefixes };
    if (isActiveDialogSource(latestActiveTab(), source)) {
      return false;
    }
    setDialog((current) => closeMatchingDeleteDialog(current, source, request));
    setObjectPage(staleDeleteSelectionObjectPage);
    return true;
  }

  return async function confirmDelete(): Promise<void> {
    const dialog = latestDialog();
    if (dialog.kind !== "confirm-delete") {
      return;
    }
    if (closeStaleDeleteDialog(dialog.source, dialog.keys, dialog.prefixes)) {
      return;
    }
    if (!isConfirmDeleteDialogSubmittable(dialog)) {
      return;
    }
    const source = dialog.source;
    const keys = dialog.keys;
    const prefixes = dialog.prefixes;
    const request = { keys, prefixes };
    try {
      await api.startDelete({
        connectionId: source.connectionId,
        bucket: source.bucket,
        ...request,
      });
      if (isActiveDialogSource(latestActiveTab(), source)) {
        await applyOptimisticDelete(source, keys, prefixes);
      }
      setDialog((current) => closeMatchingDeleteDialog(current, source, request));
    } catch (error) {
      if (closeStaleDeleteDialog(source, keys, prefixes)) {
        return;
      }
      const failure = deleteStartFailedStatus(error);
      setDialog((current) =>
        current.kind === "confirm-delete" ? { ...current, error: failure } : current,
      );
      setObjectPage((current) => ({
        ...current,
        status: failure,
      }));
    }
  };
}
