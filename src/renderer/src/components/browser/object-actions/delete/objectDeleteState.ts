import { deleteConfirmationPlan } from "../../../../../../shared/modelPlans.js";
import type { ObjectRow } from "../../../../../../shared/types.js";
import { userActionErrorMessage } from "../../../../app/state/appErrorState.js";
import { isSameDeleteDialog } from "../../../../state/dialogObjectComparisons.js";
import type { DialogSource } from "../../../../state/dialogSources.js";
import type { DialogState } from "../../../../state/dialogStore.js";
import type { ObjectPageState } from "../../../../state/objectPageStore.js";

export const DELETE_SELECTION_CHANGED_STATUS =
  "Delete selection changed. Select the items again to delete.";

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
  versioned: boolean,
): ConfirmDeleteDialogState {
  return {
    kind: "confirm-delete",
    keys: request.keys,
    prefixes: request.prefixes,
    source,
    plan: deleteConfirmationPlan({
      keys: request.keys,
      prefixes: request.prefixes,
      bucket: source.bucket,
      versioned,
    }),
    typed: "",
  };
}

export function isConfirmDeleteDialogSubmittable(dialog: ConfirmDeleteDialogState): boolean {
  return dialog.plan.level !== "typed" || dialog.typed === dialog.plan.typedValue;
}

export function closeMatchingDeleteDialog(
  current: DialogState,
  source: DialogSource,
  request: ObjectDeleteRequest,
): DialogState {
  return isSameDeleteDialog(current, source, request.keys, request.prefixes)
    ? { kind: "none" }
    : current;
}

export function staleDeleteSelectionObjectPage(current: ObjectPageState): ObjectPageState {
  return {
    ...current,
    status: DELETE_SELECTION_CHANGED_STATUS,
  };
}

export function deleteStartFailedStatus(error: unknown): string {
  return `Delete start failed: ${userActionErrorMessage(error)}`;
}
