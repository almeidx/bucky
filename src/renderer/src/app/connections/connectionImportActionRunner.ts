import { type BuckyApi } from "../../../../preload/api.js";
import { type ImportCandidate, type RendererSnapshot } from "../../../../shared/types.js";
import { type DialogStateUpdater } from "../../state/dialogStore.js";
import { type ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  connectionImportScanFailedDialogState,
  connectionImportScanStartedDialogState,
  connectionImportScanSucceededDialogState,
} from "./connectionImportDiscoveryDialogState.js";
import {
  connectionImportDiscoveryFailedStatus,
  connectionImportStatusObjectPage,
} from "./connectionImportFailureStatusState.js";
import { createConnectionImportSubmitAction } from "./connectionImportSubmitAction.js";

export type ConnectionImportApi = Pick<BuckyApi, "importCandidates" | "importConnection">;

export interface ConnectionImportActions {
  importCandidate(
    candidate: ImportCandidate,
    acceptedHttpWarning?: boolean,
    acceptPlaintextStorage?: boolean,
  ): Promise<void>;
  loadImportCandidates(): Promise<void>;
}

export interface ConnectionImportActionRunnerOptions {
  api: ConnectionImportApi;
  applyConfigSnapshot(next: RendererSnapshot): void;
  latestSnapshot(): RendererSnapshot | undefined;
  notifyImportSuccess?(candidate: ImportCandidate): void;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function createConnectionImportActions({
  api,
  applyConfigSnapshot,
  latestSnapshot,
  notifyImportSuccess,
  setDialog,
  setObjectPage,
}: ConnectionImportActionRunnerOptions): ConnectionImportActions {
  return {
    importCandidate: createConnectionImportSubmitAction({
      api,
      applyConfigSnapshot,
      latestSnapshot,
      notifyImportSuccess,
      setDialog,
      setObjectPage,
    }),
    loadImportCandidates: createConnectionImportDiscoveryAction({
      api,
      setDialog,
      setObjectPage,
    }),
  };
}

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
