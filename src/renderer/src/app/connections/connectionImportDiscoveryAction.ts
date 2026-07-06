import type { BuckyApi } from "../../../../preload/api.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  connectionImportScanFailedDialogState,
  connectionImportScanStartedDialogState,
  connectionImportScanSucceededDialogState,
} from "./connectionImportDiscoveryDialogState.js";
import {
  connectionImportDiscoveryFailedStatus,
  connectionImportStatusObjectPage,
} from "./connectionImportFailureStatusState.js";

interface ConnectionImportDiscoveryActionOptions {
  api: Pick<BuckyApi, "importCandidates">;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function createConnectionImportDiscoveryAction({
  api,
  setDialog,
  setObjectPage,
}: ConnectionImportDiscoveryActionOptions): () => Promise<void> {
  return async function loadImportCandidates(): Promise<void> {
    setDialog(connectionImportScanStartedDialogState);
    try {
      const candidates = await api.importCandidates();
      setDialog((current) => connectionImportScanSucceededDialogState(current, candidates));
    } catch (error) {
      const message = connectionImportDiscoveryFailedStatus(error);
      setDialog((current) => connectionImportScanFailedDialogState(current, message));
      setObjectPage((current) => connectionImportStatusObjectPage(current, message));
    }
  };
}
