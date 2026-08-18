import type { ImportCandidate } from "../../../../shared/types.js";
import type { DialogState } from "../../state/dialogStore.js";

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

export function connectionImportScanFailedDialogState(
  current: DialogState,
  message: string,
): DialogState {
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
