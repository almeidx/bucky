import { useSelector } from "@tanstack/react-store";
import { sessionStore } from "./appSession.js";
import { type DialogState, type DialogStateUpdater, INITIAL_DIALOG_STATE } from "./dialogState.js";
export type {
	DialogState,
	DialogStateUpdater,
	CreateObjectDialogState,
	DownloadDialogState,
	MetadataDialogState,
	MetadataDialogValues,
	RegionMismatchDialogState,
	RenameDialogState,
	UploadDialogState,
} from "./dialogState.js";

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
