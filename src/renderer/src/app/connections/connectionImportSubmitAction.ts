import type { BuckyApi } from "../../../../preload/api.js";
import type { ImportCandidate, RendererSnapshot } from "../../../../shared/types.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  connectionImportFailedStatus,
  connectionImportStatusObjectPage,
} from "./connectionImportFailureStatusState.js";
import {
  connectionImportSubmitFailedDialogState,
  connectionImportSubmittingDialogState,
} from "./connectionImportSubmitDialogState.js";
import { isPlaintextConsentRequiredError } from "./connectionEditorFailureState.js";
import {
  connectionImportPlaintextWarningDialogState,
  connectionImportWarningDialogState,
  requiresImportHttpWarning,
} from "./connectionImportWarningDialogState.js";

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
