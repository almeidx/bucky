import { formatCount } from "../../../../../shared/modelFormatting.js";
import type { RendererSnapshot } from "../../../../../shared/types.js";
import { buckyApi } from "../../../app/buckyApi.js";
import { userActionErrorMessage } from "../../../app/state/appErrorState.js";
import type { DialogState, RowCeilingDialogState } from "../../../state/dialogState.js";
import { getDialogState, setDialog } from "../../../state/dialogStore.js";
import { setObjectPage } from "../../../state/objectPageStore.js";
import { applyRowSoftCeilingSnapshot, getRendererRowSoftCeiling } from "../../../state/rendererSnapshotStore.js";

export function isRowSoftCeilingReached(
	loadedCount: number,
	isTruncated: boolean,
	ceiling = getRendererRowSoftCeiling() ?? Number.POSITIVE_INFINITY,
): boolean {
	return isTruncated && loadedCount >= ceiling;
}

export function openRowSoftCeilingDialog(
	loadedCount: number,
	ceiling = getRendererRowSoftCeiling() ?? loadedCount,
): void {
	setDialog(rowSoftCeilingDialogState(loadedCount, ceiling));
}

export async function confirmRowSoftCeiling(): Promise<void> {
	const nextCeiling = rowSoftCeilingConfirmValue(getDialogState());
	if (nextCeiling === undefined) {
		return;
	}
	setDialog((current) => (current.kind === "row-ceiling" ? { ...current, error: undefined } : current));
	let next: RendererSnapshot;
	try {
		next = await buckyApi().setRowSoftCeiling(nextCeiling);
	} catch (error) {
		const failure = rowSoftCeilingSaveFailureStatus(error);
		setDialog((current) => (current.kind === "row-ceiling" ? { ...current, error: failure } : current));
		return;
	}
	applyRowSoftCeilingSnapshot(next);
	setDialog({ kind: "none" });
	setObjectPage((current) => ({
		...current,
		continuationMessage: undefined,
		continuationStatus: undefined,
		status: rowSoftCeilingSavedStatus(nextCeiling),
	}));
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
