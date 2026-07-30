import type { ImportCandidate } from "../../../../shared/types.js";
import type { DialogState } from "../../state/dialogStore.js";

export function connectionImportScanStartedDialogState(current: DialogState): DialogState {
  return current.kind === "connection"
    ? {
        ...current,
        importError: undefined,
        importHttpWarningCandidate: undefined,
        importPlaintextCandidate: undefined,
        importLoading: true,
      }
    : { kind: "connection", importLoading: true };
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
        importCandidates: [],
        importError: message,
        importLoading: false,
      }
    : current;
}
