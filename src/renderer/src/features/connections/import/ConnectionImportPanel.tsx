import { AlertCircle, Archive, RefreshCw, ShieldAlert } from "lucide-react";
import type { ReactElement, Ref } from "react";
import type { ImportCandidate } from "../../../../../shared/types.js";
import { DescriptionList } from "../../../components/DescriptionList.js";
import { Alert, AlertDescription, AlertTitle } from "../../../components/ui/alert.js";
import { Badge } from "../../../components/ui/badge.js";
import { Button } from "../../../components/ui/button.js";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "../../../components/ui/empty.js";
import { Skeleton } from "../../../components/ui/skeleton.js";
import { Spinner } from "../../../components/ui/spinner.js";
import type { ConnectionImportError } from "../../../state/dialogState.js";
import {
	useRendererImportAvailable,
	useRendererImportAwsReadable,
	useRendererImportRcloneReadable,
} from "../../../state/rendererSnapshotStore.js";
import { ConnectionImportCandidateList } from "./ConnectionImportCandidateList.js";
import {
	buildConnectionImportSectionModel,
	type ConnectionImportHttpWarningModel,
	type ConnectionImportScanButtonModel,
} from "./connectionImportSectionModel.js";

interface ConnectionImportPanelProps {
	importCandidates?: readonly ImportCandidate[];
	importError?: ConnectionImportError;
	importHttpWarningCandidate?: ImportCandidate;
	importLoading: boolean;
	importingCandidateId?: string;
	importPlaintextCandidate?: ImportCandidate;
	selectedCandidateId?: string;
	selectedCandidateRef?: Ref<HTMLButtonElement>;
	onLoadImports: () => Promise<void>;
	onSelectCandidate: (candidateId: string) => void;
}

export function ConnectionImportPanel({
	importCandidates,
	importError,
	importHttpWarningCandidate,
	importLoading,
	importingCandidateId,
	importPlaintextCandidate,
	selectedCandidateId,
	selectedCandidateRef,
	onLoadImports,
	onSelectCandidate,
}: ConnectionImportPanelProps): ReactElement {
	const importAwsReadable = useRendererImportAwsReadable();
	const importRcloneReadable = useRendererImportRcloneReadable();
	const model = buildConnectionImportSectionModel({
		importAvailable: useRendererImportAvailable(),
		importCandidates,
		importError,
		importHttpWarningCandidate,
		importLoading,
		importingCandidateId,
	});
	return (
		<div className="flex flex-col gap-3">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div aria-label="Profile source availability" className="flex flex-wrap gap-1">
					<Badge variant={importAwsReadable ? "secondary" : "outline"}>
						AWS CLI {importAwsReadable ? "available" : "unavailable"}
					</Badge>
					<Badge variant={importRcloneReadable ? "secondary" : "outline"}>
						rclone {importRcloneReadable ? "available" : "unavailable"}
					</Badge>
				</div>
				<ConnectionImportScanButton scanButton={model.scanButton} onLoadImports={onLoadImports} />
			</div>

			{model.statusMessage && (
				<output aria-live="polite" className="text-muted-foreground">
					{model.statusMessage}
				</output>
			)}
			{importLoading && <ConnectionImportLoadingRows />}
			{model.error && <ConnectionImportErrorAlert error={model.error} />}
			{model.emptyMessage && (
				<Empty className="border py-6">
					<EmptyHeader>
						<EmptyMedia variant="icon">
							<Archive aria-hidden="true" />
						</EmptyMedia>
						<output aria-live="polite">
							<EmptyTitle>{model.emptyMessage}</EmptyTitle>
						</output>
						<EmptyDescription>Add an S3 profile to AWS CLI or rclone, then scan again.</EmptyDescription>
					</EmptyHeader>
				</Empty>
			)}
			<ConnectionImportCandidateList
				disabled={importingCandidateId !== undefined || importLoading}
				rows={model.candidateRows}
				selectedCandidateId={selectedCandidateId}
				selectedCandidateRef={selectedCandidateRef}
				onSelectCandidate={onSelectCandidate}
			/>
			<ConnectionImportHttpWarning candidate={importHttpWarningCandidate} warning={model.httpWarning} />
			<ConnectionImportPlaintextWarning candidate={importPlaintextCandidate} />
		</div>
	);
}

function ConnectionImportLoadingRows(): ReactElement {
	return (
		<div aria-hidden="true" className="flex flex-col gap-2">
			<Skeleton className="h-16 w-full" />
			<Skeleton className="h-16 w-full" />
		</div>
	);
}

function ConnectionImportErrorAlert({ error }: { error: ConnectionImportError }): ReactElement {
	const discoveryFailure = error.kind === "scan";
	return (
		<Alert variant="destructive">
			<AlertCircle aria-hidden="true" />
			<AlertTitle>{discoveryFailure ? "Couldn’t scan profiles" : "Import failed"}</AlertTitle>
			<AlertDescription>
				{error.message} {discoveryFailure ? "Check the profile files, then retry." : "Retry the selected profile."}
			</AlertDescription>
		</Alert>
	);
}

interface ConnectionImportHttpWarningProps {
	candidate?: ImportCandidate;
	warning?: ConnectionImportHttpWarningModel;
}

function ConnectionImportHttpWarning({ candidate, warning }: ConnectionImportHttpWarningProps): ReactElement | null {
	if (!candidate || !warning) {
		return null;
	}

	return (
		<Alert id="connection-import-http-warning">
			<ShieldAlert aria-hidden="true" />
			<AlertTitle>Unencrypted HTTP connection</AlertTitle>
			<AlertDescription className="grid gap-2">
				<span>{warning.message}</span>
				<DescriptionList items={[{ label: "Endpoint", value: warning.endpointPreview }]} />
			</AlertDescription>
		</Alert>
	);
}

interface ConnectionImportPlaintextWarningProps {
	candidate?: ImportCandidate;
}

function ConnectionImportPlaintextWarning({ candidate }: ConnectionImportPlaintextWarningProps): ReactElement | null {
	if (!candidate) {
		return null;
	}
	return (
		<Alert id="connection-import-plaintext-warning">
			<ShieldAlert aria-hidden="true" />
			<AlertTitle>Plaintext credential storage</AlertTitle>
			<AlertDescription>
				{candidate.displayName} credentials cannot be stored in the OS keyring. Importing stores them in the plaintext
				config file.
			</AlertDescription>
		</Alert>
	);
}

interface ConnectionImportScanButtonProps {
	scanButton: ConnectionImportScanButtonModel;
	onLoadImports: () => Promise<void>;
}

function ConnectionImportScanButton({ scanButton, onLoadImports }: ConnectionImportScanButtonProps): ReactElement {
	return (
		<Button
			aria-label={scanButton.ariaLabel}
			className="w-fit"
			disabled={scanButton.disabled}
			id="connection-import-scan"
			onClick={() => void onLoadImports()}
			size="sm"
			type="button"
			variant="secondary"
		>
			<ScanButtonIcon scanButton={scanButton} />
			{scanButton.label}
		</Button>
	);
}

function ScanButtonIcon({ scanButton }: { scanButton: ConnectionImportScanButtonModel }): ReactElement {
	return scanButton.loading ? (
		<Spinner aria-hidden="true" data-icon="inline-start" />
	) : (
		<RefreshCw aria-hidden="true" data-icon="inline-start" />
	);
}
