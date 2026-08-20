import { formatCount } from "../../../../shared/modelFormatting.js";
import type { DialogState } from "../../state/dialogStore.js";
import { userActionErrorMessage } from "../../app/state/appErrorState.js";

export type RowCeilingDialogState = Extract<DialogState, { kind: "row-ceiling" }>;

export function isRowSoftCeilingReached(
  loadedCount: number,
  isTruncated: boolean,
  ceiling: number,
): boolean {
  return isTruncated && loadedCount >= ceiling;
}

export function rowSoftCeilingDialogState(
  loadedCount: number,
  ceiling: number,
): RowCeilingDialogState {
  return {
    kind: "row-ceiling",
    loadedCount,
    ceiling,
    nextCeiling: suggestedRowSoftCeiling(loadedCount, ceiling),
  };
}

export function isValidRowSoftCeiling(dialog: RowCeilingDialogState): boolean {
  return (
    Number.isFinite(dialog.nextCeiling) &&
    dialog.nextCeiling > dialog.ceiling &&
    dialog.nextCeiling >= dialog.loadedCount
  );
}

export function rowSoftCeilingConfirmValue(dialog: DialogState): number | undefined {
  if (dialog.kind !== "row-ceiling" || !isValidRowSoftCeiling(dialog)) {
    return undefined;
  }
  return Math.floor(dialog.nextCeiling);
}

export function rowSoftCeilingSaveFailureStatus(error: unknown): string {
  return `Row soft ceiling save failed: ${userActionErrorMessage(error)}`;
}

export function rowSoftCeilingSavedStatus(nextCeiling: number): string {
  return `Row soft ceiling raised to ${formatCount(nextCeiling)} rows.`;
}

export function suggestedRowSoftCeiling(loadedCount: number, ceiling: number): number {
  return Math.max(loadedCount + 1000, ceiling + 1000, ceiling * 2);
}
