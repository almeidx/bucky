import type { ReactElement } from "react";
import type { ObjectDialogState } from "../../state/dialogState.js";
import type { RenameDialogState } from "../../state/dialogStore.js";
import { BatchRenameDialog } from "./BatchRenameDialog.js";
import { ConfirmDeleteDialog } from "./ConfirmDeleteDialog.js";
import { CreateObjectDialog } from "./CreateObjectDialog.js";
import { assertNever } from "./dialogContentExhaustive.js";
import { MetadataRewriteDialog } from "./MetadataRewriteDialog.js";
import { PresignDialog } from "./PresignDialog.js";
import { updateRenameDialogField } from "./renameDialogFieldState.js";
import { SingleObjectRenameDialog } from "./SingleObjectRenameDialog.js";
import { singleObjectRenameRow } from "./singleObjectRenameState.js";
import { TagsDialog } from "./TagsDialog.js";
import { type RenameDialogFormFieldChange, useRenameDialogForm } from "./useRenameDialogForm.js";

export function ObjectDialogContent({ dialog }: { dialog: ObjectDialogState }): ReactElement {
	switch (dialog.kind) {
		case "create-object":
			return <CreateObjectDialog dialog={dialog} />;
		case "confirm-delete":
			return <ConfirmDeleteDialog dialog={dialog} />;
		case "rename":
			return <RenameDialog dialog={dialog} />;
		case "tags":
			return <TagsDialog dialog={dialog} />;
		case "metadata":
			return <MetadataRewriteDialog dialog={dialog} />;
		case "presign":
			return <PresignDialog dialog={dialog} />;
	}
	return assertNever(dialog);
}

function RenameDialog({ dialog }: { dialog: RenameDialogState }): ReactElement {
	const form = useRenameDialogForm(dialog);
	const singleObject = singleObjectRenameRow(dialog);
	const onFieldChange: RenameDialogFormFieldChange = (field, value) => updateRenameDialogField(dialog, field, value);

	if (singleObject) {
		return (
			<SingleObjectRenameDialog dialog={dialog} form={form} onFieldChange={onFieldChange} singleObject={singleObject} />
		);
	}

	return <BatchRenameDialog dialog={dialog} form={form} onFieldChange={onFieldChange} />;
}
