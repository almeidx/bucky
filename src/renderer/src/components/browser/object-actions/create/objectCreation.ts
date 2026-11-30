import { createObjectKey } from "../../../../../../shared/modelCreateObject.js";
import type { CreateObjectKind, CreateObjectRequest, ObjectRow } from "../../../../../../shared/types.js";
import { buckyApi } from "../../../../app/buckyApi.js";
import { userActionErrorMessage } from "../../../../app/state/appErrorState.js";
import { closeContextMenus } from "../../../../state/contextMenuStore.js";
import { isActiveDialogSource } from "../../../../state/dialogSourceActiveGuards.js";
import { isSameDialogSource } from "../../../../state/dialogSourceBaseComparisons.js";
import { dialogSourceFromTab } from "../../../../state/dialogSourceFactories.js";
import {
	type CreateObjectDialogState,
	type DialogState,
	getDialogState,
	setDialog,
} from "../../../../state/dialogStore.js";
import { getObjectPage, setObjectPage } from "../../../../state/objectPageStore.js";
import { getRendererActiveTab } from "../../../../state/rendererSnapshotStore.js";

export function openCreateObjectDialog(
	kind: CreateObjectKind,
	source = dialogSourceFromTab(getRendererActiveTab()),
): void {
	if (!source) {
		return;
	}
	closeContextMenus();
	setDialog({ kind: "create-object", objectKind: kind, name: "", source });
}

/** Creates the folder or file named in the open create dialog, at the location the dialog was opened from. */
export async function confirmCreateObject(): Promise<void> {
	const dialog = getDialogState();
	if (dialog.kind !== "create-object") {
		return;
	}
	if (!isActiveDialogSource(getRendererActiveTab(), dialog.source)) {
		closeMatchingCreationDialog(dialog);
		setObjectPage((current) => ({
			...current,
			status: "Creation location changed. Open the action again in the current folder.",
		}));
		return;
	}
	let key: string;
	try {
		key = createObjectKey(dialog.source.prefix, dialog.name, dialog.objectKind);
	} catch (error) {
		applyCreationFailure(dialog, userActionErrorMessage(error));
		return;
	}
	if (getObjectPage().rows.some((row) => row.key === key)) {
		applyCreationFailure(dialog, `A ${creationLabel(dialog)} named “${dialog.name}” already exists in this location.`);
		return;
	}

	const request: CreateObjectRequest = {
		connectionId: dialog.source.connectionId,
		bucket: dialog.source.bucket,
		prefix: dialog.source.prefix,
		name: dialog.name,
		kind: dialog.objectKind,
		conflictPolicy: "cancel",
	};
	try {
		const row = await buckyApi().createObject(request);
		if (isActiveDialogSource(getRendererActiveTab(), dialog.source)) {
			applyCreatedRow(dialog, row);
		}
		closeMatchingCreationDialog(dialog);
	} catch (error) {
		if (!isActiveDialogSource(getRendererActiveTab(), dialog.source)) {
			closeMatchingCreationDialog(dialog);
			return;
		}
		applyCreationFailure(dialog, userActionErrorMessage(error));
	}
}

function applyCreatedRow(dialog: CreateObjectDialogState, row: ObjectRow): void {
	setObjectPage((current) => ({
		...current,
		rows: current.rows.some((currentRow) => currentRow.key === row.key) ? current.rows : [...current.rows, row],
		status: `Created ${creationLabel(dialog)} “${dialog.name}”.`,
	}));
}

function applyCreationFailure(dialog: CreateObjectDialogState, message: string): void {
	setDialog((current) => (isSameCreationDialog(current, dialog) ? { ...current, error: message } : current));
	setObjectPage((current) => ({ ...current, status: message }));
}

function closeMatchingCreationDialog(dialog: CreateObjectDialogState): void {
	setDialog((current) => (isSameCreationDialog(current, dialog) ? { kind: "none" } : current));
}

function isSameCreationDialog(
	current: DialogState,
	expected: CreateObjectDialogState,
): current is CreateObjectDialogState {
	return (
		current.kind === "create-object" &&
		isSameDialogSource(current.source, expected.source) &&
		current.objectKind === expected.objectKind &&
		current.name === expected.name
	);
}

function creationLabel(dialog: CreateObjectDialogState): "file" | "folder" {
	return dialog.objectKind === "folder" ? "folder" : "file";
}
