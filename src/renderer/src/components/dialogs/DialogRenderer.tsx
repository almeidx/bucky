import type { ReactElement } from "react";
import type { OpenDialogState } from "../../state/dialogState.js";
import { useDialogState } from "../../state/dialogStore.js";
import { connectionDialogClassName, connectionDialogFocus, ConnectionForm } from "../connections/ConnectionForm.js";
import { ConfirmDeleteBucketDialog, confirmDeleteBucketDialogFocus } from "./ConfirmDeleteBucketDialog.js";
import {
	CONFIRM_DELETE_DIALOG_CLASS_NAME,
	ConfirmDeleteDialog,
	confirmDeleteDialogFocus,
} from "./ConfirmDeleteDialog.js";
import { ConfirmRemoveConnectionDialog } from "./ConfirmRemoveConnectionDialog.js";
import { CreateObjectDialog, createObjectDialogFocus } from "./CreateObjectDialog.js";
import { ConfirmationDialogFrame, type DialogDeclaration, DialogFrame } from "./DialogFrame.js";
import { DownloadDialog, downloadDialogFocus } from "./DownloadDialog.js";
import { LoadAllDialog } from "./LoadAllDialog.js";
import { ManualBucketDialog, manualBucketDialogFocus } from "./ManualBucketDialog.js";
import { MetadataRewriteDialog } from "./MetadataRewriteDialog.js";
import { PresignDialog } from "./PresignDialog.js";
import { RegionMismatchDialog, regionMismatchDialogFocus } from "./RegionMismatchDialog.js";
import { RenameDialog, renameDialogFocus } from "./RenameDialog.js";
import { RowCeilingDialog } from "./RowCeilingDialog.js";
import { TagsDialog } from "./TagsDialog.js";
import { UploadDialog, uploadDialogFocus } from "./UploadDialog.js";

// Every dialog kind, declared once: what it renders, which frame it sits in,
// and anything about that frame only this kind needs. A kind added to the
// dialog state union does not compile until it has an entry here.
const DIALOGS: { [Kind in OpenDialogState["kind"]]: DialogDeclaration<Extract<OpenDialogState, { kind: Kind }>> } = {
	connection: {
		Content: ConnectionForm,
		frame: "form",
		className: connectionDialogClassName,
		focus: connectionDialogFocus,
	},
	"confirm-remove-connection": { Content: ConfirmRemoveConnectionDialog, frame: "confirmation" },
	"confirm-delete-bucket": {
		Content: ConfirmDeleteBucketDialog,
		frame: "confirmation",
		focus: confirmDeleteBucketDialogFocus,
	},
	"manual-bucket": { Content: ManualBucketDialog, frame: "compact-form", focus: manualBucketDialogFocus },
	"region-mismatch": { Content: RegionMismatchDialog, frame: "confirmation", focus: regionMismatchDialogFocus },
	"create-object": { Content: CreateObjectDialog, frame: "compact-form", focus: createObjectDialogFocus },
	"confirm-delete": {
		Content: ConfirmDeleteDialog,
		frame: "confirmation",
		instance: (dialog) => dialog.attemptId,
		className: () => CONFIRM_DELETE_DIALOG_CLASS_NAME,
		focus: confirmDeleteDialogFocus,
	},
	rename: {
		Content: RenameDialog,
		frame: "compact-form",
		instance: (dialog) => dialog.attemptId,
		focus: renameDialogFocus,
	},
	tags: { Content: TagsDialog, frame: "compact-form" },
	metadata: { Content: MetadataRewriteDialog, frame: "compact-form" },
	presign: { Content: PresignDialog, frame: "compact-form" },
	download: { Content: DownloadDialog, frame: "compact-form", focus: downloadDialogFocus },
	upload: { Content: UploadDialog, frame: "compact-form", focus: uploadDialogFocus },
	"load-all": { Content: LoadAllDialog, frame: "plain" },
	"row-ceiling": { Content: RowCeilingDialog, frame: "compact-form" },
};

export function DialogRenderer(): ReactElement | null {
	const dialog = useDialogState();
	if (dialog.kind === "none") {
		return null;
	}
	// The entry for `dialog.kind` takes exactly this dialog's state; the lookup loses that pairing.
	const declaration = DIALOGS[dialog.kind] as DialogDeclaration<OpenDialogState>;
	const Frame = declaration.frame === "confirmation" ? ConfirmationDialogFrame : DialogFrame;
	return (
		<Frame declaration={declaration} dialog={dialog}>
			<declaration.Content dialog={dialog} />
		</Frame>
	);
}
