import type { ReactElement } from "react";
import type { OpenDialogState } from "../../state/dialogState.js";
import { useDialogState } from "../../state/dialogStore.js";
import {
	ConfirmDeleteBucketDialog,
	confirmDeleteBucketDialogFocus,
} from "../buckets/delete/ConfirmDeleteBucketDialog.js";
import { ManualBucketDialog, manualBucketDialogFocus } from "../buckets/manual/ManualBucketDialog.js";
import {
	connectionDialogClassName,
	connectionDialogFocus,
	ConnectionForm,
} from "../connections/form/ConnectionForm.js";
import { ConfirmRemoveConnectionDialog } from "../connections/removal/ConfirmRemoveConnectionDialog.js";
import { ConfirmationDialogFrame, type DialogDeclaration, DialogFrame } from "../dialogs/DialogFrame.js";
import { LoadAllDialog } from "../listing/load-all/LoadAllDialog.js";
import { RegionMismatchDialog, regionMismatchDialogFocus } from "../listing/region-adoption/RegionMismatchDialog.js";
import { RowCeilingDialog } from "../listing/row-ceiling/RowCeilingDialog.js";
import { CreateObjectDialog, createObjectDialogFocus } from "../object-actions/create/CreateObjectDialog.js";
import {
	CONFIRM_DELETE_DIALOG_CLASS_NAME,
	ConfirmDeleteDialog,
	confirmDeleteDialogFocus,
} from "../object-actions/delete/ConfirmDeleteDialog.js";
import { RenameDialog, renameDialogFocus } from "../object-actions/rename/RenameDialog.js";
import { MetadataRewriteDialog } from "../object-details/metadata/MetadataRewriteDialog.js";
import { PresignDialog } from "../object-details/presign/PresignDialog.js";
import { TagsDialog } from "../object-details/tags/TagsDialog.js";
import { DownloadDialog, downloadDialogFocus } from "../transfers/download/DownloadDialog.js";
import { UploadDialog, uploadDialogFocus } from "../transfers/upload/UploadDialog.js";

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
