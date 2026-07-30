import type { DialogState } from "../../state/dialogStore.js";

export function connectionImportSubmittingDialogState(
  current: DialogState,
  candidateId: string,
): DialogState {
  return current.kind === "connection"
    ? {
        ...current,
        importError: undefined,
        importHttpWarningCandidate: undefined,
        importPlaintextCandidate: undefined,
        importingCandidateId: candidateId,
      }
    : current;
}

export function connectionImportSubmitFailedDialogState(
  current: DialogState,
  message: string,
): DialogState {
  return current.kind === "connection"
    ? {
        ...current,
        importError: message,
        importingCandidateId: undefined,
      }
    : current;
}
