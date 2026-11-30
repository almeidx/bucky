import { toast } from "sonner";
import type { ImportCandidate } from "../../../../shared/types.js";
import { requiresImportHttpWarning } from "../../components/connections/connectionHelpers.js";
import type { DialogState } from "../../state/dialogState.js";
import { setDialog } from "../../state/dialogStore.js";
import { setObjectPage } from "../../state/objectPageStore.js";
import { applyConfigSnapshot, getRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { buckyApi } from "../buckyApi.js";
import { userActionErrorMessage } from "../state/appErrorState.js";
import { isPlaintextConsentRequiredError } from "./connectionEditor.js";

/** Scans for AWS CLI and rclone profiles and lists them in the connection dialog's import view. */
export async function loadImportCandidates(): Promise<void> {
	setDialog(connectionImportScanStartedDialogState);
	try {
		const candidates = await buckyApi().importCandidates();
		setDialog((current) => connectionImportScanSucceededDialogState(current, candidates));
	} catch (error) {
		const message = `Import discovery failed: ${userActionErrorMessage(error)}`;
		setDialog((current) => connectionImportScanFailedDialogState(current, message));
		setObjectPage((current) => ({ ...current, status: message }));
	}
}

/**
 * Imports a discovered profile as a connection. A candidate that sends its
 * secret over HTTP, and any candidate while no keyring is available, first
 * stops at a warning in the dialog; the caller repeats the import with the
 * matching acceptance once the user agrees.
 */
export async function importCandidate(
	candidate: ImportCandidate,
	acceptedHttpWarning = false,
	acceptPlaintextStorage = false,
): Promise<void> {
	if (requiresImportHttpWarning(candidate) && !acceptedHttpWarning) {
		setDialog((current) => connectionImportWarningDialogState(current, candidate));
		return;
	}
	if (getRendererSnapshot()?.capabilities.keyringAvailable === false && !acceptPlaintextStorage) {
		setDialog((current) => connectionImportPlaintextWarningDialogState(current, candidate));
		return;
	}
	setDialog((current) => connectionImportSubmittingDialogState(current, candidate.id));
	try {
		const next = await buckyApi().importConnection(candidate.id, acceptedHttpWarning, acceptPlaintextStorage);
		applyConfigSnapshot(next);
		toast.success(`Imported ${candidate.displayName}`, {
			description: `Source: ${candidate.source === "aws" ? "AWS CLI" : "rclone"}.`,
		});
		setDialog({ kind: "none" });
	} catch (error) {
		if (isPlaintextConsentRequiredError(error)) {
			setDialog((current) => connectionImportPlaintextWarningDialogState(current, candidate));
			return;
		}
		const message = `Import failed: ${userActionErrorMessage(error)}`;
		setDialog((current) => connectionImportSubmitFailedDialogState(current, message));
		setObjectPage((current) => ({ ...current, status: message }));
	}
}

export function connectionImportScanStartedDialogState(current: DialogState): DialogState {
	return current.kind === "connection"
		? {
				...current,
				importCandidates: undefined,
				importError: undefined,
				importHttpWarningCandidate: undefined,
				importPlaintextCandidate: undefined,
				importMode: true,
				importReturnToManual: current.importMode ? current.importReturnToManual : true,
				importLoading: true,
				importingCandidateId: undefined,
			}
		: { kind: "connection", importMode: true, importLoading: true };
}

export function connectionImportScanSucceededDialogState(
	current: DialogState,
	candidates: ImportCandidate[],
): DialogState {
	return current.kind === "connection"
		? {
				...current,
				importCandidates: candidates,
				importError: undefined,
				importHttpWarningCandidate: undefined,
				importPlaintextCandidate: undefined,
				importMode: true,
				importLoading: false,
			}
		: current;
}

export function connectionImportScanFailedDialogState(current: DialogState, message: string): DialogState {
	return current.kind === "connection"
		? {
				...current,
				importCandidates: undefined,
				importError: message,
				importMode: true,
				importLoading: false,
			}
		: current;
}

export function connectionImportSubmittingDialogState(current: DialogState, candidateId: string): DialogState {
	return current.kind === "connection"
		? {
				...current,
				importError: undefined,
				importHttpWarningCandidate: retainImportWarningCandidate(current.importHttpWarningCandidate, candidateId),
				importPlaintextCandidate: retainImportWarningCandidate(current.importPlaintextCandidate, candidateId),
				importMode: true,
				importingCandidateId: candidateId,
			}
		: current;
}

export function connectionImportSubmitFailedDialogState(current: DialogState, message: string): DialogState {
	return current.kind === "connection"
		? {
				...current,
				importError: message,
				importingCandidateId: undefined,
			}
		: current;
}

export function connectionImportWarningDialogState(current: DialogState, candidate: ImportCandidate): DialogState {
	return current.kind === "connection"
		? {
				...current,
				importError: undefined,
				importHttpWarningCandidate: candidate,
				importPlaintextCandidate: undefined,
				importMode: true,
			}
		: { kind: "connection", importHttpWarningCandidate: candidate, importMode: true };
}

export function connectionImportPlaintextWarningDialogState(
	current: DialogState,
	candidate: ImportCandidate,
): DialogState {
	return current.kind === "connection"
		? {
				...current,
				importError: undefined,
				importHttpWarningCandidate: undefined,
				importPlaintextCandidate: candidate,
				importMode: true,
				importingCandidateId: undefined,
			}
		: { kind: "connection", importPlaintextCandidate: candidate, importMode: true };
}

function retainImportWarningCandidate<T extends { id: string }>(
	candidate: T | undefined,
	candidateId: string,
): T | undefined {
	return candidate?.id === candidateId ? candidate : undefined;
}
