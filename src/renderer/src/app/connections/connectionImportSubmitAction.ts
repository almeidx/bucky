import { type BuckyApi } from "../../../../preload/api.js";
import { type ImportCandidate, type RendererSnapshot } from "../../../../shared/types.js";
import { requiresImportHttpWarning } from "../../components/connections/connectionHelpers.js";
import { type DialogState, type DialogStateUpdater } from "../../state/dialogStore.js";
import { type ObjectPageUpdater } from "../../state/objectPageStore.js";
import { isPlaintextConsentRequiredError } from "./connectionEditorFailureState.js";
import {
  connectionImportFailedStatus,
  connectionImportStatusObjectPage,
} from "./connectionImportFailureStatusState.js";

interface ConnectionImportSubmitActionOptions {
  api: Pick<BuckyApi, "importConnection">;
  applyConfigSnapshot(next: RendererSnapshot): void;
  latestSnapshot(): RendererSnapshot | undefined;
  notifyImportSuccess?(candidate: ImportCandidate): void;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function createConnectionImportSubmitAction({
  api,
  applyConfigSnapshot,
  latestSnapshot,
  notifyImportSuccess,
  setDialog,
  setObjectPage,
}: ConnectionImportSubmitActionOptions): (
  candidate: ImportCandidate,
  acceptedHttpWarning?: boolean,
  acceptPlaintextStorage?: boolean,
) => Promise<void> {
  return async function importCandidate(
    candidate: ImportCandidate,
    acceptedHttpWarning = false,
    acceptPlaintextStorage = false,
  ): Promise<void> {
    if (requiresImportHttpWarning(candidate) && !acceptedHttpWarning) {
      setDialog((current) => connectionImportWarningDialogState(current, candidate));
      return;
    }
    if (latestSnapshot()?.capabilities.keyringAvailable === false && !acceptPlaintextStorage) {
      setDialog((current) => connectionImportPlaintextWarningDialogState(current, candidate));
      return;
    }
    setDialog((current) => connectionImportSubmittingDialogState(current, candidate.id));
    try {
      const next = await api.importConnection(
        candidate.id,
        acceptedHttpWarning,
        acceptPlaintextStorage,
      );
      applyConfigSnapshot(next);
      notifyImportSuccess?.(candidate);
      setDialog({ kind: "none" });
    } catch (error) {
      if (isPlaintextConsentRequiredError(error)) {
        setDialog((current) => connectionImportPlaintextWarningDialogState(current, candidate));
        return;
      }
      const message = connectionImportFailedStatus(error);
      setDialog((current) => connectionImportSubmitFailedDialogState(current, message));
      setObjectPage((current) => connectionImportStatusObjectPage(current, message));
    }
  };
}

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
