import { formatCount } from "../../../../shared/modelFormatting.js";
import { userActionErrorMessage } from "../../app/state/appErrorState.js";
import type { DialogState, RowCeilingDialogState } from "../../state/dialogState.js";

export function isRowSoftCeilingReached(loadedCount: number, isTruncated: boolean, ceiling: number): boolean {
	return isTruncated && loadedCount >= ceiling;
}

export function rowSoftCeilingDialogState(loadedCount: number, ceiling: number): RowCeilingDialogState {
	return {
		kind: "row-ceiling",
		loadedCount,
		ceiling,
		nextCeiling: suggestedRowSoftCeiling(loadedCount, ceiling),
	};
}

function isValidRowSoftCeiling(dialog: RowCeilingDialogState): boolean {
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
	return `Couldn’t save the row limit: ${userActionErrorMessage(error)}`;
}

export function rowSoftCeilingSavedStatus(nextCeiling: number): string {
	return `Row limit set to ${formatCount(nextCeiling)} rows.`;
}

function suggestedRowSoftCeiling(loadedCount: number, ceiling: number): number {
	return Math.max(loadedCount + 1000, ceiling + 1000, ceiling * 2);
}

interface RowCeilingDialogFormValues {
	nextCeiling: number;
}

export function rowCeilingDialogFormValues(dialog: RowCeilingDialogState): RowCeilingDialogFormValues {
	return { nextCeiling: dialog.nextCeiling };
}

export function rowCeilingDialogWithFormValues(
	dialog: RowCeilingDialogState,
	values: RowCeilingDialogFormValues,
): RowCeilingDialogState {
	return { ...dialog, nextCeiling: values.nextCeiling };
}

export function isValidRowCeilingDialogFormValues(
	dialog: RowCeilingDialogState,
	values: RowCeilingDialogFormValues,
): boolean {
	return isValidRowSoftCeiling(rowCeilingDialogWithFormValues(dialog, values));
}
