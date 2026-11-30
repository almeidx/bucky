import { useSelector } from "@tanstack/react-store";
import { sessionStore } from "./appSession.js";
import { type ConnectionSelectionSource, isActiveDialogSource } from "./dialogSources.js";
import type { DialogState, DialogStateUpdater } from "./dialogState.js";
import { setObjectPage } from "./objectPageStore.js";
import { getRendererActiveTab } from "./rendererSnapshotStore.js";

export const INITIAL_DIALOG_STATE: DialogState = { kind: "none" };

export const dialogStore = sessionStore(INITIAL_DIALOG_STATE as DialogState, (store) => ({
	setDialog(update: DialogStateUpdater): void {
		store.setState((current) => (typeof update === "function" ? update(current) : update));
	},
	resetDialog(): void {
		store.setState(() => INITIAL_DIALOG_STATE);
	},
}));

export function setDialog(update: DialogStateUpdater): void {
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

/**
 * Checks, before or after a step of a dialog's submission, that the active
 * tab is still at the dialog's `source`. When it is not, the submission ends
 * through `closeStaleDialog` and this returns true.
 */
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
