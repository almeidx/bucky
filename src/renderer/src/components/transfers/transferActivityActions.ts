import { useEffect, useReducer } from "react";
import { toast } from "sonner";
import type { OperationReport, TransferItem } from "../../../../shared/types.js";
import { buckyApi } from "../../app/buckyApi.js";
import { userActionErrorMessage } from "../../app/state/appErrorState.js";
import { sessionStore } from "../../state/appSession.js";
import { setObjectPage } from "../../state/objectPageStore.js";

export type TransferRowActionKind = "cancel" | "copy" | "open" | "retry" | "reveal";

export interface OperationReportActionResult {
	failure?: string;
}

// The actions currently awaiting the main process, by key. A pending action
// ignores repeat requests, and the drawer disables its control and keeps its
// row where it is until the action settles.
const pendingActionStore = sessionStore({ keys: new Set<string>() as ReadonlySet<string> }, (store) => ({
	add(key: string): void {
		store.setState((state) => ({ keys: new Set(state.keys).add(key) }));
	},
	delete(key: string): void {
		store.setState((state) => {
			const keys = new Set(state.keys);
			keys.delete(key);
			return { keys };
		});
	},
}));

/**
 * Re-renders through React state instead of `useSelector`: an external-store
 * read renders on its own, ahead of state its consumer sets when the action's
 * promise settles. A React state update commits together with that state, so a
 * row never shows its action settled while its menu is still open.
 */
export function usePendingTransferActionKeys(): ReadonlySet<string> {
	const [, renderPendingActions] = useReducer((revision: number) => revision + 1, 0);
	useEffect(() => {
		const subscription = pendingActionStore.subscribe(renderPendingActions);
		return () => subscription.unsubscribe();
	}, []);
	return pendingActionStore.state.keys;
}

function transferRowActionKey(id: TransferItem["id"], action: TransferRowActionKind): string {
	return `transfer:${id}:${action}`;
}

const TRANSFER_ROW_ACTIONS: readonly TransferRowActionKind[] = ["cancel", "copy", "open", "retry", "reveal"];

export function pendingTransferRowAction(
	id: TransferItem["id"],
	pendingActionKeys: ReadonlySet<string>,
): TransferRowActionKind | undefined {
	return TRANSFER_ROW_ACTIONS.find((action) => pendingActionKeys.has(transferRowActionKey(id, action)));
}

export function cancelTransfer(id: TransferItem["id"], failureLabel = "Cancel transfer"): Promise<void> {
	return runTransferRowAction(id, "cancel", failureLabel, () => buckyApi().cancelTransfer(id));
}

export function retryTransfer(id: TransferItem["id"], failureLabel = "Retry transfer"): Promise<void> {
	return runTransferRowAction(id, "retry", failureLabel, () => buckyApi().retryTransfer(id));
}

export function copyTransferLocalPath(id: TransferItem["id"], path: string): Promise<void> {
	return runTransferRowAction(
		id,
		"copy",
		"Copy local path",
		() => navigator.clipboard.writeText(path),
		"Local path copied",
	);
}

export function openTransferLocalPath(id: TransferItem["id"], path: string): Promise<void> {
	return runTransferRowAction(id, "open", "Open local path", () => buckyApi().openPath(path));
}

export function revealTransferLocalPath(id: TransferItem["id"], path: string): Promise<void> {
	return runTransferRowAction(id, "reveal", "Reveal local path", () => buckyApi().revealPath(path));
}

export function cancelOperation(id: OperationReport["id"]): Promise<OperationReportActionResult> {
	return runOperationAction(id, "cancel", "Cancel operation", () => buckyApi().cancelOperation(id));
}

export function retryOperation(id: OperationReport["id"]): Promise<OperationReportActionResult> {
	return runOperationAction(id, "retry", "Retry operation", () => buckyApi().retryOperation(id));
}

export function exportOperationReport(id: OperationReport["id"]): Promise<OperationReportActionResult> {
	return runOperationAction(id, "export", "Export report", () => buckyApi().exportOperationReport(id));
}

/** A row action reports its failure as a toast; the row itself stays as it is. */
async function runTransferRowAction(
	id: TransferItem["id"],
	kind: TransferRowActionKind,
	failureLabel: string,
	action: () => Promise<unknown>,
	successMessage?: string,
): Promise<void> {
	const actionKey = transferRowActionKey(id, kind);
	if (pendingActionStore.state.keys.has(actionKey)) {
		return;
	}
	pendingActionStore.actions.add(actionKey);
	try {
		await action();
		if (successMessage) {
			toast.success(successMessage);
		}
	} catch (error) {
		toast.error(transferActivityActionFailedStatus(failureLabel, error));
	} finally {
		pendingActionStore.actions.delete(actionKey);
	}
}

/** An operation action returns its failure for the report card to show, and mirrors it in the object-page status. */
async function runOperationAction(
	id: OperationReport["id"],
	kind: "cancel" | "export" | "retry",
	label: string,
	action: () => Promise<unknown>,
): Promise<OperationReportActionResult> {
	const actionKey = `operation:${id}:${kind}`;
	if (pendingActionStore.state.keys.has(actionKey)) {
		return {};
	}
	pendingActionStore.actions.add(actionKey);
	try {
		await action();
		return {};
	} catch (error) {
		const failure = transferActivityActionFailedStatus(label, error);
		setObjectPage((current) => ({ ...current, status: failure }));
		return { failure };
	} finally {
		pendingActionStore.actions.delete(actionKey);
	}
}

export function transferActivityActionFailedStatus(label: string, error: unknown): string {
	return `${label} failed: ${userActionErrorMessage(error)}`;
}
