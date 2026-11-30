import type { DialogState } from "../../state/dialogStore.js";

export type ActiveDialogState = Exclude<DialogState, { kind: "none" }>;
export type ConfirmationDialogState = Extract<
	ActiveDialogState,
	{
		kind: "confirm-delete" | "confirm-delete-bucket" | "confirm-remove-connection" | "region-mismatch";
	}
>;
export type StandardDialogState = Exclude<ActiveDialogState, ConfirmationDialogState>;
