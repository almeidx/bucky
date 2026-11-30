import type { ObjectRow, RemoteCopyMode, RenamePlan } from "../../../../shared/types.js";
import { buckyApi } from "../../app/buckyApi.js";
import { userActionErrorMessage } from "../../app/state/appErrorState.js";
import { onAppSessionReset } from "../../state/appSession.js";
import { closeContextMenu } from "../../state/contextMenuStore.js";
import { type DialogSource, dialogSourceFromTab, isActiveDialogSource } from "../../state/dialogSources.js";
import { isSameRenameDialogAttempt, type RenameDialogState } from "../../state/dialogState.js";
import { closeDialogIfSourceInactive, getDialogState, setDialog } from "../../state/dialogStore.js";
import { setObjectPage } from "../../state/objectPageStore.js";
import { getActiveObjectSelection } from "../../state/objectSelectionStoreSelectors.js";
import { getRendererActiveTab } from "../../state/rendererSnapshotStore.js";
import {
	batchRenamePlanForDialog,
	isRenameDisabled,
	isSameRenameDialogScope,
	type RenameDialogFormField,
	type RenameDialogFormValues,
	renameDialogWithFieldValue,
	singleObjectRenameDefaultName,
	singleObjectRenamePlan,
	singleObjectRenameRow,
} from "./renameDialogState.js";

type RenameDialogOpenMode = "move-dialog" | "single-object";

interface ObjectRenameDialogStateOptions {
	mode?: RenameDialogOpenMode;
	operation?: RemoteCopyMode;
	rows: ObjectRow[];
	source?: DialogSource;
}

// Never rewound, not even when the app session resets, so an attempt from an
// ended session cannot share its id with a dialog opened in the next one.
let nextRenameDialogAttemptId = 0;

// Dialog states whose rename request is in flight: the state a confirmation was
// made on and the state it replaced it with.
let pendingDialogs = new WeakSet<RenameDialogState>();

onAppSessionReset(() => {
	pendingDialogs = new WeakSet();
});

/** Opens the move/copy dialog (or the single-file rename dialog) for `rows`, default: the active selection. */
export function openRenameDialog(
	rows?: ObjectRow[],
	source?: DialogSource,
	operation: RemoteCopyMode = "move",
	mode: RenameDialogOpenMode = "move-dialog",
): void {
	const selection = getActiveObjectSelection();
	const dialog = buildObjectRenameDialogState({
		mode,
		operation,
		rows: rows ?? selection.selectedRows,
		source: source ?? dialogSourceFromTab(selection.activeTab),
	});
	if (dialog) {
		setDialog(dialog);
	}
}

/** Writes one edited field into the open rename dialog, unless `dialog` is no longer the one open. */
export function updateRenameDialogField<K extends RenameDialogFormField>(
	dialog: RenameDialogState,
	field: K,
	value: RenameDialogFormValues[K],
): void {
	setDialog((current) =>
		isSameRenameDialogScope(current, dialog) ? renameDialogWithFieldValue(current, field, value) : current,
	);
}

/**
 * Queues the rename, move or copy described by `attempt` (default: the open
 * rename dialog). Ignored unless `attempt` is still the open dialog and has no
 * request in flight.
 */
export async function confirmRename(attempt?: RenameDialogState): Promise<void> {
	const currentDialog = getDialogState();
	const dialog = attempt ?? (currentDialog.kind === "rename" ? currentDialog : undefined);
	if (
		!dialog ||
		pendingDialogs.has(dialog) ||
		(currentDialog.kind === "rename" && pendingDialogs.has(currentDialog)) ||
		!isSameRenameDialogAttempt(currentDialog, dialog)
	) {
		return;
	}
	if (closeStaleRenameDialog(dialog)) {
		return;
	}
	if (isRenameDisabled(dialog)) {
		return;
	}
	const ownedAttempt = { ...dialog, requestRevision: crypto.randomUUID() };
	setDialog((current) => (isSameRenameDialogAttempt(current, dialog) ? ownedAttempt : current));
	if (!isSameRenameDialogAttempt(getDialogState(), ownedAttempt)) {
		return;
	}
	pendingDialogs.add(dialog);
	pendingDialogs.add(ownedAttempt);
	const { plan, singleObject } = objectRenamePlanForDialog(ownedAttempt);
	try {
		await buckyApi().startRename(ownedAttempt.source.connectionId, plan);
		if (singleObject && isActiveDialogSource(getRendererActiveTab(), dialog.source)) {
			setObjectPage((current) => ({
				...current,
				status: "Rename queued. Refresh after it finishes to update this list.",
			}));
			closeContextMenu();
		}
		closeMatchingRenameDialog(ownedAttempt);
	} catch (error) {
		if (closeStaleRenameDialog(ownedAttempt)) {
			return;
		}
		if (!isSameRenameDialogAttempt(getDialogState(), ownedAttempt)) {
			return;
		}
		const failure = renameStartFailedStatus(ownedAttempt, error);
		setDialog((current) =>
			isSameRenameDialogAttempt(current, ownedAttempt) ? renameAttemptFailureState(current, failure) : current,
		);
		setObjectPage((current) => ({
			...current,
			status: failure,
		}));
	} finally {
		pendingDialogs.delete(dialog);
		pendingDialogs.delete(ownedAttempt);
	}
}

function closeStaleRenameDialog(dialog: RenameDialogState): boolean {
	return closeDialogIfSourceInactive(
		dialog.source,
		(current) => isSameRenameDialogAttempt(current, dialog),
		renameSelectionChangedStatus(dialog),
	);
}

function closeMatchingRenameDialog(dialog: RenameDialogState): void {
	setDialog((current) => (isSameRenameDialogAttempt(current, dialog) ? { kind: "none" } : current));
}

function renameAttemptFailureState(dialog: RenameDialogState, error: string): RenameDialogState {
	const { requestRevision: _requestRevision, ...rest } = dialog;
	return { ...rest, error };
}

function renameSelectionChangedStatus(dialog: RenameDialogState): string {
	return dialog.operation === "copy"
		? "Copy selection changed. Select the items again to copy."
		: dialog.singleObjectName === undefined
			? "Move selection changed. Select the items again to move."
			: "Rename selection changed. Select the items again to rename or move.";
}

function renameStartFailedStatus(dialog: RenameDialogState, error: unknown): string {
	if (dialog.singleObjectName !== undefined) {
		return `Rename start failed: ${userActionErrorMessage(error)}`;
	}
	return `${dialog.operation === "copy" ? "Copy" : "Move"} could not be queued: ${userActionErrorMessage(error)}`;
}

function objectRenamePlanForDialog(dialog: RenameDialogState): { plan: RenamePlan; singleObject?: ObjectRow } {
	const singleObject = singleObjectRenameRow(dialog);
	return {
		singleObject,
		plan: (singleObject ? singleObjectRenamePlan(dialog, singleObject) : undefined) ?? batchRenamePlanForDialog(dialog),
	};
}

export function buildObjectRenameDialogState({
	mode = "move-dialog",
	operation = "move",
	rows,
	source,
}: ObjectRenameDialogStateOptions): RenameDialogState | undefined {
	if (!source || rows.length === 0) {
		return undefined;
	}
	const prefixes = rows.filter((row) => row.type === "prefix").map((row) => row.key);
	const singleObject =
		mode === "single-object" && operation === "move" && rows.length === 1
			? rows.find((row) => row.type === "object")
			: undefined;
	const typedTarget = prefixes.length === 0 ? undefined : prefixes.length === 1 ? "prefix" : "bucket";

	return {
		kind: "rename",
		attemptId: ++nextRenameDialogAttemptId,
		rows,
		source,
		operation,
		destinationBucket: source.bucket,
		destinationPrefix: source.prefix,
		remoteConflictPolicy: "cancel",
		singleObjectName: singleObject ? singleObjectRenameDefaultName(singleObject) : undefined,
		typed: "",
		typedTarget,
		typedValue: typedTarget === "prefix" ? prefixes[0] : typedTarget === "bucket" ? source.bucket : undefined,
	};
}
