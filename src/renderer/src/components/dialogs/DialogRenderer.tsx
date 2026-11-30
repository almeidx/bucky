import type { ReactElement } from "react";
import { useDialogState } from "../../state/dialogStore.js";
import { ConfirmationDialogFrame } from "./ConfirmationDialogFrame.js";
import { DialogContent } from "./DialogContent.js";
import { DialogFrame } from "./DialogFrame.js";
import type { ActiveDialogState, ConfirmationDialogState } from "./DialogRenderer.types.js";

export function DialogRenderer(): ReactElement | null {
	const dialog = useDialogState();
	if (dialog.kind === "none") {
		return null;
	}
	const content = <DialogContent dialog={dialog} />;

	if (isConfirmationDialog(dialog)) {
		return <ConfirmationDialogFrame dialog={dialog}>{content}</ConfirmationDialogFrame>;
	}

	return <DialogFrame dialog={dialog}>{content}</DialogFrame>;
}

function isConfirmationDialog(dialog: ActiveDialogState): dialog is ConfirmationDialogState {
	return (
		dialog.kind === "confirm-delete" ||
		dialog.kind === "confirm-delete-bucket" ||
		dialog.kind === "confirm-remove-connection" ||
		dialog.kind === "region-mismatch"
	);
}
