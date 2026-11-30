import { Download, File } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import { ButtonGroup } from "#components/ui/button-group";
import { Spinner } from "#components/ui/spinner";
import { useDownloadAttempt, usePreviewPending } from "../../../state/requestLifecycleStore.js";
import { requestDownload } from "../../transfers/download/downloadActions.js";
import { previewShownObject } from "../inspectorActions.js";

export function InspectorDetailsPrimaryActions(): ReactElement {
	const downloadPending = Boolean(useDownloadAttempt());
	const previewPending = usePreviewPending();
	return (
		<ButtonGroup aria-label="Primary object actions" className="min-w-0 flex-1">
			<Button
				aria-label={downloadPending ? "Preparing download" : "Download"}
				className="flex-1"
				disabled={downloadPending}
				onClick={() => void requestDownload()}
				size="sm"
				type="button"
			>
				{downloadPending ? (
					<Spinner aria-hidden="true" data-icon="inline-start" />
				) : (
					<Download data-icon="inline-start" />
				)}
				{downloadPending ? "Preparing" : "Download"}
			</Button>
			<Button
				aria-label="Preview object"
				className="flex-1"
				disabled={previewPending}
				onClick={previewShownObject}
				size="sm"
				type="button"
				variant="outline"
			>
				{previewPending ? <Spinner data-icon="inline-start" /> : <File data-icon="inline-start" />}
				{previewPending ? "Previewing" : "Preview"}
			</Button>
		</ButtonGroup>
	);
}
