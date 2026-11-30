import type { ReactElement } from "react";
import { ConnectionScopedDialogContent } from "./ConnectionScopedDialogContent.js";
import { assertNever } from "./dialogContentExhaustive.js";
import type { ActiveDialogState } from "./DialogRenderer.types.js";
import { DownloadDialog } from "./DownloadDialog.js";
import { LoadAllDialog } from "./LoadAllDialog.js";
import { ObjectDialogContent } from "./ObjectDialogContent.js";
import { RowCeilingDialog } from "./RowCeilingDialog.js";
import { UploadDialog } from "./UploadDialog.js";

export function DialogContent({ dialog }: { dialog: ActiveDialogState }): ReactElement {
	switch (dialog.kind) {
		case "connection":
		case "confirm-remove-connection":
		case "confirm-delete-bucket":
		case "manual-bucket":
		case "region-mismatch":
			return <ConnectionScopedDialogContent dialog={dialog} />;
		case "download":
			return <DownloadDialog dialog={dialog} />;
		case "upload":
			return <UploadDialog dialog={dialog} />;
		case "load-all":
			return (
				<LoadAllDialog
					estimateMessage={dialog.estimate.message}
					filterText={dialog.filterText}
					reason={dialog.reason}
				/>
			);
		case "row-ceiling":
			return <RowCeilingDialog dialog={dialog} />;
		case "confirm-delete":
		case "create-object":
		case "rename":
		case "tags":
		case "metadata":
		case "presign":
			return <ObjectDialogContent dialog={dialog} />;
	}
	return assertNever(dialog);
}
