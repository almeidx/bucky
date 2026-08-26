import { deleteConfirmationPlan } from "../../../../../../shared/modelPlans.js";
import type { DeleteVersioningStatus, ObjectRow } from "../../../../../../shared/types.js";
import { userActionErrorMessage } from "../../../../app/state/appErrorState.js";
import { isSameDeleteDialog } from "../../../../state/dialogObjectComparisons.js";
import type { DialogSource } from "../../../../state/dialogSources.js";
import type { DialogState } from "../../../../state/dialogStore.js";
import type { ObjectPageState } from "../../../../state/objectPageStore.js";

export const DELETE_LOCATION_CHANGED_STATUS =
  "Delete location changed. Reopen the delete request from the current location.";

export interface ObjectDeleteRequest {
  keys: string[];
  prefixes: string[];
}

export type ConfirmDeleteDialogState = Extract<DialogState, { kind: "confirm-delete" }>;

export function objectDeleteRequestForRows(
  rows: readonly ObjectRow[],
): ObjectDeleteRequest | undefined {
  const keys = rows.filter((row) => row.type !== "prefix").map((row) => row.key);
  const prefixes = rows.filter((row) => row.type === "prefix").map((row) => row.key);
  return keys.length > 0 || prefixes.length > 0 ? { keys, prefixes } : undefined;
}

export function confirmDeleteDialogState(
  source: DialogSource,
  request: ObjectDeleteRequest,
  rows: ObjectRow[],
  attemptId: number,
  versioningStatus: DeleteVersioningStatus,
): ConfirmDeleteDialogState {
  return {
    kind: "confirm-delete",
    attemptId,
    keys: request.keys,
    prefixes: request.prefixes,
    rows,
    source,
    plan: deleteConfirmationPlan({
      keys: request.keys,
      prefixes: request.prefixes,
      bucket: source.bucket,
      rows,
      versioningStatus,
    }),
    typed: "",
    versioningStatus,
  };
}

export function isConfirmDeleteDialogSubmittable(dialog: ConfirmDeleteDialogState): boolean {
  return dialog.plan.level !== "typed" || dialog.typed === dialog.plan.typedValue;
}

export function closeMatchingDeleteDialog(current: DialogState, attemptId: number): DialogState {
  return isSameDeleteDialog(current, attemptId) ? { kind: "none" } : current;
}

export function staleDeleteLocationObjectPage(current: ObjectPageState): ObjectPageState {
  return {
    ...current,
    status: DELETE_LOCATION_CHANGED_STATUS,
  };
}

export function updateDeleteDialogVersioning(
  current: DialogState,
  attemptId: number,
  versioningStatus: DeleteVersioningStatus,
): DialogState {
  if (current.kind !== "confirm-delete" || current.attemptId !== attemptId) {
    return current;
  }
  return {
    ...current,
    plan: deleteConfirmationPlan({
      bucket: current.source.bucket,
      keys: current.keys,
      prefixes: current.prefixes,
      rows: current.rows,
      versioningStatus,
    }),
    versioningStatus,
  };
}

export function deleteStartFailedStatus(error: unknown): string {
  return `Delete start failed: ${userActionErrorMessage(error)}`;
}
