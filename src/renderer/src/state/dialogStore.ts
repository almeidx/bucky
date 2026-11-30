import { useSelector } from "@tanstack/react-store";
import { sessionStore, type Update } from "./appSession.js";
import { type ConnectionSelectionSource, isActiveDialogSource } from "./dialogSources.js";
import type { DialogState } from "./dialogState.js";
import { setObjectPage } from "./objectPageStore.js";
import { getRendererActiveTab } from "./rendererSnapshotStore.js";

const INITIAL_DIALOG_STATE: DialogState = { kind: "none" };

export const dialogStore = sessionStore(INITIAL_DIALOG_STATE as DialogState, (store) => ({
	setDialog(update: Update<DialogState>): void {
		store.setState((current) => (typeof update === "function" ? update(current) : update));
	},
	resetDialog(): void {
		store.setState(() => INITIAL_DIALOG_STATE);
	},
}));

export function setDialog(update: Update<DialogState>): void {
	dialogStore.actions.setDialog(update);
}

export function resetDialog(): void {
	dialogStore.actions.resetDialog();
}

export function getDialogState(): DialogState {
	return dialogStore.state;
}

export function isDialogOpen(): boolean {
	return dialogStore.state.kind !== "none";
}

export function useDialogState(): DialogState {
	return useSelector(dialogStore);
}

/**
 * The end of a submission whose dialog no longer applies, because the user
 * left the location it was opened from: the dialog is closed when
 * `isSubmittedDialog` still recognises the open one, and the object page says
 * why nothing happened.
 */
export function closeStaleDialog(isSubmittedDialog: (current: DialogState) => boolean, staleStatus: string): void {
	setDialog((current) => (isSubmittedDialog(current) ? { kind: "none" } : current));
	setObjectPage((current) => ({ ...current, status: staleStatus }));
}

export function closeDialogIfSourceInactive(
	source: ConnectionSelectionSource,
	isSubmittedDialog: (current: DialogState) => boolean,
	staleStatus: string,
): boolean {
	if (isActiveDialogSource(getRendererActiveTab(), source)) {
		return false;
	}
	closeStaleDialog(isSubmittedDialog, staleStatus);
	return true;
}
