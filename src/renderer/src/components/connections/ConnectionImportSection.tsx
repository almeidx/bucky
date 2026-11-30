import { Archive, Info } from "lucide-react";
import type { ReactElement } from "react";
import { Alert, AlertDescription } from "#components/ui/alert";
import { Button } from "#components/ui/button";
import { loadImportCandidates } from "../../app/connections/connectionImport.js";
import { useRendererImportAvailable } from "../../state/rendererSnapshotStore.js";
import { FieldDescription, FieldGroup, FieldLegend, FieldSet } from "../ui/field.js";

const IMPORT_UNAVAILABLE_MESSAGE = "AWS CLI and rclone import files are unreadable or absent in this runtime.";

export function ConnectionImportSection(): ReactElement {
	const importAvailable = useRendererImportAvailable();
	return (
		<FieldSet>
			<FieldLegend>Import</FieldLegend>
			<FieldDescription>Review masked AWS CLI and rclone profiles before importing one.</FieldDescription>
			<FieldGroup className="gap-2.5">
				<Button
					aria-label="Import connections"
					className="w-fit"
					disabled={!importAvailable}
					id="connection-import-launcher"
					onClick={() => void loadImportCandidates()}
					type="button"
					variant="secondary"
				>
					<Archive aria-hidden="true" data-icon="inline-start" />
					{importAvailable ? "Import connections" : "Import unavailable"}
				</Button>
				{!importAvailable && (
					<Alert>
						<Info aria-hidden="true" />
						<AlertDescription>{IMPORT_UNAVAILABLE_MESSAGE}</AlertDescription>
					</Alert>
				)}
			</FieldGroup>
		</FieldSet>
	);
}
