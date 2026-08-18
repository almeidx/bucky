import type { ImportCandidate } from "../../../../shared/types.js";
import { requiresImportHttpWarning } from "../../components/connections/connectionHelpers.js";
import type { DialogState } from "../../state/dialogStore.js";

export { requiresImportHttpWarning };

export function connectionImportWarningDialogState(
  current: DialogState,
  candidate: ImportCandidate,
): DialogState {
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
