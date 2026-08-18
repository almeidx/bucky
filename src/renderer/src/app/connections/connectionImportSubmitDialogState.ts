import type { DialogState } from "../../state/dialogStore.js";

export function connectionImportSubmittingDialogState(
  current: DialogState,
  candidateId: string,
): DialogState {
  return current.kind === "connection"
    ? {
        ...current,
        importError: undefined,
        importHttpWarningCandidate: retainImportWarningCandidate(
          current.importHttpWarningCandidate,
          candidateId,
        ),
        importPlaintextCandidate: retainImportWarningCandidate(
          current.importPlaintextCandidate,
          candidateId,
        ),
        importMode: true,
        importingCandidateId: candidateId,
      }
    : current;
}

function retainImportWarningCandidate<T extends { id: string }>(
  candidate: T | undefined,
  candidateId: string,
): T | undefined {
  return candidate?.id === candidateId ? candidate : undefined;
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
