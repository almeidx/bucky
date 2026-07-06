import type { ImportCandidate } from "../../../../shared/types.js";
import { isHttpEndpoint } from "../../components/connections/connectionHelpers.js";
import type { DialogState } from "../../state/dialogStore.js";

export function requiresImportHttpWarning(candidate: ImportCandidate): boolean {
  return (
    candidate.requiresHttpWarning ??
    Boolean(isHttpEndpoint(candidate.endpoint) && candidate.hasSecret)
  );
}

export function connectionImportWarningDialogState(
  current: DialogState,
  candidate: ImportCandidate,
): DialogState {
  return current.kind === "connection"
    ? { ...current, importError: undefined, importHttpWarningCandidate: candidate }
    : { kind: "connection", importHttpWarningCandidate: candidate };
}
