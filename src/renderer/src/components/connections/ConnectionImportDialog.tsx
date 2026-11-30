import { Check, ShieldAlert } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactElement } from "react";
import { Button } from "#components/ui/button";
import { DialogClose, DialogDescription, DialogHeader, DialogTitle } from "#components/ui/dialog";
import { Spinner } from "#components/ui/spinner";
import type { ImportCandidate } from "../../../../shared/types.js";
import { importCandidate, loadImportCandidates } from "../../app/connections/connectionImport.js";
import type { ConnectionDialogState } from "../../state/dialogState.js";
import { setDialog } from "../../state/dialogStore.js";
import { useRendererImportAvailable } from "../../state/rendererSnapshotStore.js";
import { DialogFormFooter } from "../dialogs/DialogFormFooter.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME, DialogScrollableBody } from "../dialogs/DialogScrollableBody.js";
import { requiresImportHttpWarning } from "./connectionHelpers.js";
import { ConnectionImportPanel } from "./ConnectionImportPanel.js";
import { buildConnectionImportSectionModel } from "./connectionImportSectionModel.js";

export function ConnectionImportDialog({ dialog }: { dialog: ConnectionDialogState }): ReactElement {
	const { importCandidates, importError, importingCandidateId } = dialog;
	const importLoading = dialog.importLoading ?? false;
	const importAvailable = useRendererImportAvailable();
	const [requestedCandidateId, setRequestedCandidateId] = useState<string>();
	const surfaceRef = useRef<HTMLDivElement>(null);
	const selectedCandidateRef = useRef<HTMLButtonElement>(null);
	const primaryActionRef = useRef<HTMLButtonElement>(null);
	const initialResultFocusAppliedRef = useRef(false);
	const restoreSelectionFocusRef = useRef(false);
	const restoreScanFocusRef = useRef(false);
	const selectedCandidate = resolveSelectedCandidate(importCandidates, requestedCandidateId);
	const httpWarningCandidate =
		dialog.importHttpWarningCandidate?.id === selectedCandidate?.id ? dialog.importHttpWarningCandidate : undefined;
	const plaintextCandidate =
		dialog.importPlaintextCandidate?.id === selectedCandidate?.id ? dialog.importPlaintextCandidate : undefined;
	const importPending = importingCandidateId !== undefined;
	const model = buildConnectionImportSectionModel({
		importAvailable,
		importCandidates,
		importError,
		importHttpWarningCandidate: httpWarningCandidate,
		importLoading,
		importingCandidateId,
	});

	function resetImportFeedback(): void {
		setDialog((current) =>
			current.kind === "connection"
				? {
						...current,
						importError: undefined,
						importHttpWarningCandidate: undefined,
						importPlaintextCandidate: undefined,
					}
				: current,
		);
	}

	function exitImportMode(): void {
		setDialog((current) =>
			current.kind === "connection"
				? {
						...current,
						importCandidates: undefined,
						importError: undefined,
						importHttpWarningCandidate: undefined,
						importLoading: false,
						importMode: false,
						importPlaintextCandidate: undefined,
						importReturnToManual: false,
						importingCandidateId: undefined,
					}
				: current,
		);
	}

	useEffect(() => {
		if (initialResultFocusAppliedRef.current || importLoading || httpWarningCandidate || plaintextCandidate) {
			return;
		}
		initialResultFocusAppliedRef.current = true;
		let cancelled = false;
		queueMicrotask(() => {
			if (cancelled) {
				return;
			}
			const target =
				selectedCandidateRef.current ?? surfaceRef.current?.querySelector<HTMLButtonElement>("#connection-import-scan");
			target?.focus({ preventScroll: true });
		});
		return () => {
			cancelled = true;
		};
	}, [httpWarningCandidate, importLoading, plaintextCandidate, selectedCandidate?.id]);

	useLayoutEffect(() => {
		if (restoreSelectionFocusRef.current && !httpWarningCandidate && !plaintextCandidate) {
			restoreSelectionFocusRef.current = false;
			selectedCandidateRef.current?.focus({ preventScroll: true });
		}
	}, [httpWarningCandidate, plaintextCandidate]);

	useEffect(() => {
		if (importLoading || !restoreScanFocusRef.current) {
			return;
		}
		restoreScanFocusRef.current = false;
		surfaceRef.current?.querySelector<HTMLButtonElement>("#connection-import-scan")?.focus({ preventScroll: true });
	}, [importLoading]);

	useLayoutEffect(() => {
		if (httpWarningCandidate || plaintextCandidate) {
			primaryActionRef.current?.focus({ preventScroll: true });
		}
	}, [httpWarningCandidate, plaintextCandidate]);

	return (
		<div
			aria-busy={importPending}
			className={DIALOG_FORM_LAYOUT_CLASS_NAME}
			id="connection-import-dialog"
			ref={surfaceRef}
			tabIndex={-1}
		>
			<DialogHeader>
				<DialogTitle>Import Connections</DialogTitle>
				<DialogDescription>
					Select one detected profile and review its security requirements before import.
				</DialogDescription>
			</DialogHeader>
			<DialogScrollableBody viewportClassName="scroll-fade overscroll-contain">
				<ConnectionImportPanel
					importHttpWarningCandidate={httpWarningCandidate}
					importLoading={importLoading}
					importPending={importPending}
					importPlaintextCandidate={plaintextCandidate}
					model={model}
					selectedCandidateId={selectedCandidate?.id}
					selectedCandidateRef={selectedCandidateRef}
					onLoadImports={() => {
						restoreScanFocusRef.current = document.activeElement?.id === "connection-import-scan";
						return loadImportCandidates();
					}}
					onSelectCandidate={(candidateId) => {
						resetImportFeedback();
						setRequestedCandidateId(candidateId);
					}}
				/>
			</DialogScrollableBody>
			<DialogFormFooter className="flex-col sm:flex-row">
				{dialog.importReturnToManual ? (
					<Button
						className="w-full sm:mr-auto sm:w-auto"
						disabled={importPending}
						onClick={exitImportMode}
						type="button"
						variant="outline"
					>
						Back
					</Button>
				) : (
					<DialogClose
						disabled={importPending}
						render={
							<Button
								className="w-full sm:mr-auto sm:w-auto"
								disabled={importPending}
								type="button"
								variant="outline"
							/>
						}
					>
						Cancel
					</DialogClose>
				)}
				{(httpWarningCandidate || plaintextCandidate) && (
					<Button
						className="w-full sm:w-auto"
						disabled={importPending}
						onClick={() => {
							restoreSelectionFocusRef.current = true;
							resetImportFeedback();
						}}
						type="button"
						variant="outline"
					>
						Review profiles
					</Button>
				)}
				<Button
					aria-describedby={
						httpWarningCandidate
							? "connection-import-http-warning"
							: plaintextCandidate
								? "connection-import-plaintext-warning"
								: undefined
					}
					aria-label={primaryActionAriaLabel(
						selectedCandidate,
						httpWarningCandidate,
						plaintextCandidate,
						importPending,
					)}
					className="w-full sm:w-auto"
					disabled={importPending || importLoading || !selectedCandidate || !isCandidateAvailable(selectedCandidate)}
					onClick={() => {
						if (!selectedCandidate) {
							return;
						}
						if (httpWarningCandidate) {
							void importCandidate(selectedCandidate, true);
						} else if (plaintextCandidate) {
							void importCandidate(selectedCandidate, requiresImportHttpWarning(selectedCandidate), true);
						} else {
							void importCandidate(selectedCandidate);
						}
					}}
					ref={primaryActionRef}
					type="button"
				>
					{importPending ? (
						<Spinner aria-hidden="true" data-icon="inline-start" />
					) : httpWarningCandidate || plaintextCandidate ? (
						<ShieldAlert aria-hidden="true" data-icon="inline-start" />
					) : (
						<Check aria-hidden="true" data-icon="inline-start" />
					)}
					{primaryActionLabel(httpWarningCandidate, plaintextCandidate, importPending)}
				</Button>
			</DialogFormFooter>
		</div>
	);
}

function resolveSelectedCandidate(
	candidates: readonly ImportCandidate[] | undefined,
	requestedCandidateId: string | undefined,
): ImportCandidate | undefined {
	return (
		candidates?.find((candidate) => candidate.id === requestedCandidateId && isCandidateAvailable(candidate)) ??
		candidates?.find(isCandidateAvailable)
	);
}

function isCandidateAvailable(candidate: ImportCandidate): boolean {
	return candidate.hasSecret && candidate.unavailableReason === undefined;
}

function primaryActionLabel(
	httpWarningCandidate: ImportCandidate | undefined,
	plaintextCandidate: ImportCandidate | undefined,
	importPending: boolean,
): string {
	if (importPending) {
		return "Importing";
	}
	if (httpWarningCandidate) {
		return "Accept HTTP risk and import";
	}
	if (plaintextCandidate) {
		return "Allow plaintext and import";
	}
	return "Import selected";
}

function primaryActionAriaLabel(
	selectedCandidate: ImportCandidate | undefined,
	httpWarningCandidate: ImportCandidate | undefined,
	plaintextCandidate: ImportCandidate | undefined,
	importPending: boolean,
): string {
	const label = primaryActionLabel(httpWarningCandidate, plaintextCandidate, importPending);
	if (!selectedCandidate) {
		return label;
	}
	const source = selectedCandidate.source === "aws" ? "AWS CLI" : "rclone";
	return `${label}: ${selectedCandidate.displayName} from ${source}`;
}
