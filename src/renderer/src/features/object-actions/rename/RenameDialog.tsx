import { useForm } from "@tanstack/react-form";
import type { ReactElement } from "react";
import { objectTableRef, pathInputRef } from "../../../app/focusTargets.js";
import type { RenameDialogState } from "../../../state/dialogState.js";
import type { DialogFocus } from "../../dialogs/DialogFrame.js";
import { firstConnected } from "../../dialogs/returnFocus.js";
import { useDialogFormSync } from "../../dialogs/useDialogFormSync.js";
import { BatchRenameDialog } from "./BatchRenameDialog.js";
import { confirmRename } from "./objectRename.js";
import { renameDialogFormValues, renameDialogWithFormValues, singleObjectRenameRow } from "./renameDialogState.js";
import { SingleObjectRenameDialog } from "./SingleObjectRenameDialog.js";

export const renameDialogFocus: DialogFocus<RenameDialogState> = {
	initial: (dialog) =>
		dialog.singleObjectName === undefined
			? "#batch-rename-destination-prefix:not(:disabled)"
			: "#single-object-rename-name",
	claims: () => ["command-palette", "object-operation"],
	final:
		(_dialog, { claimed, opener }) =>
		() =>
			firstConnected([...claimed, opener]) ?? objectTableRef.current ?? pathInputRef.current,
};

export function RenameDialog({ dialog }: { dialog: RenameDialogState }): ReactElement {
	const form = useRenameDialogForm(dialog);
	const singleObject = singleObjectRenameRow(dialog);
	return singleObject ? (
		<SingleObjectRenameDialog dialog={dialog} form={form} singleObject={singleObject} />
	) : (
		<BatchRenameDialog dialog={dialog} form={form} />
	);
}

export function useRenameDialogForm(dialog: RenameDialogState) {
	const form = useForm({
		defaultValues: renameDialogFormValues(dialog),
		onSubmit: async ({ value }) => {
			await confirmRename(renameDialogWithFormValues(dialog, value));
		},
	});
	useDialogFormSync(form, dialog, renameDialogFormValues);
	return form;
}

export type RenameDialogFormApi = ReturnType<typeof useRenameDialogForm>;
