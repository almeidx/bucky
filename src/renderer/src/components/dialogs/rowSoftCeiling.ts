import type { RendererSnapshot } from "../../../../shared/types.js";
import { buckyApi } from "../../app/buckyApi.js";
import { getDialogState, setDialog } from "../../state/dialogStore.js";
import { setObjectPage } from "../../state/objectPageStore.js";
import { applyRowSoftCeilingSnapshot, getRendererRowSoftCeiling } from "../../state/rendererSnapshotStore.js";
import {
	isRowSoftCeilingReached as isRowSoftCeilingReachedState,
	rowSoftCeilingConfirmValue,
	rowSoftCeilingDialogState,
	rowSoftCeilingSaveFailureStatus,
	rowSoftCeilingSavedStatus,
} from "./rowSoftCeilingState.js";

export function isRowSoftCeilingReached(
	loadedCount: number,
	isTruncated: boolean,
	ceiling = getRendererRowSoftCeiling() ?? Number.POSITIVE_INFINITY,
): boolean {
	return isRowSoftCeilingReachedState(loadedCount, isTruncated, ceiling);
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
