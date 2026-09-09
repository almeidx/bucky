import type {
  AppState,
  BrowseTabState,
  CapabilityStatus,
  ConnectionId,
  CreateConnectionInput,
  OperationReport,
  RendererSnapshot,
  TabId,
  TransferItem,
  UpdateConnectionInput,
} from "../shared/types.js";
import { makeReport, makeTransferStressFixtures } from "./e2eMockOperationFixtures.js";
import { makeFirstRunState, makeSnapshot, makeState } from "./e2eMockSnapshotFixtures.js";
import {
  addMockConnection,
  rememberMockBucketRegion,
  removeMockConnection,
  setMockDownloadPreferences,
  setMockRowSoftCeiling,
  setMockVerboseLogging,
  updateMockConnection,
} from "./e2eMockStoreConfig.js";
import { createE2eMockListenerChannel } from "./e2eMockStoreEvents.js";
import { closeMockTabState, setMockLayoutState, upsertMockTabState } from "./e2eMockStoreState.js";

type TransferListener = (items: TransferItem[]) => void;
type ReportListener = (items: OperationReport[]) => void;
type SnapshotListener = (snapshot: RendererSnapshot) => void;

export interface E2eMockStore {
  currentSnapshot(): RendererSnapshot;
  capabilities(): CapabilityStatus;
  createConnection(input: CreateConnectionInput): RendererSnapshot;
  updateConnection(input: UpdateConnectionInput): RendererSnapshot;
  removeConnection(id: ConnectionId): RendererSnapshot;
  rememberBucketRegion(
    connectionId: ConnectionId,
    bucket: string,
    region: string,
  ): RendererSnapshot;
  pushReport(kind: OperationReport["kind"], summary: string): OperationReport;
  setDownloadPreferences(directory: string | undefined, alwaysAsk: boolean): RendererSnapshot;
  setRowSoftCeiling(ceiling: number): RendererSnapshot;
  setVerboseLogging(verbose: boolean): RendererSnapshot;
  updateTab(tab: BrowseTabState): AppState;
  closeTab(tabId: TabId): AppState;
  setLayout(layout: AppState["layout"]): AppState;
  onTransfersChanged(callback: TransferListener): () => void;
  onReportsChanged(callback: ReportListener): () => void;
  onSnapshotChanged(callback: SnapshotListener): () => void;
}

export function createE2eMockStore(): E2eMockStore {
  const firstRun = process.env.BUCKY_E2E_EMPTY_SHELL === "1";
  let state = firstRun ? makeFirstRunState() : makeState();
  const stressFixtures =
    ["1", "large"].includes(process.env.BUCKY_E2E_TRANSFER_STRESS ?? "") ||
    process.env.BUCKY_E2E_SESSION_RESTORE === "1"
      ? makeTransferStressFixtures(process.env.BUCKY_E2E_TRANSFER_STRESS === "large")
      : { reports: [], transfers: [] };
  if (process.env.BUCKY_E2E_SESSION_RESTORE === "1") {
    state = { ...state, recentReports: stressFixtures.reports };
  }
  let snapshot = makeSnapshot(state);
  if (firstRun) {
    snapshot = {
      ...snapshot,
      config: { ...snapshot.config, connections: [] },
    };
  }
  let transfers: TransferItem[] = stressFixtures.transfers;
  let reports: OperationReport[] = stressFixtures.reports;
  let operationSequence = 0;
  let connectionSequence = 1;
  const transferListeners = createE2eMockListenerChannel<TransferItem[]>();
  const reportListeners = createE2eMockListenerChannel<OperationReport[]>();
  const snapshotListeners = createE2eMockListenerChannel<RendererSnapshot>();

  const currentSnapshot = (): RendererSnapshot => ({
    ...snapshot,
    state,
    transfers,
  });
  const emitSnapshot = () => {
    snapshotListeners.emit(currentSnapshot());
  };
  const emitReports = () => {
    reportListeners.emit([...reports]);
  };

  return {
    currentSnapshot,
    capabilities: () => snapshot.capabilities,
    createConnection: (input) => {
      connectionSequence += 1;
      snapshot = addMockConnection(snapshot, input, connectionSequence);
      emitSnapshot();
      return currentSnapshot();
    },
    updateConnection: (input) => {
      snapshot = updateMockConnection(snapshot, input);
      emitSnapshot();
      return currentSnapshot();
    },
    removeConnection: (id) => {
      snapshot = removeMockConnection(snapshot, id);
      emitSnapshot();
      return currentSnapshot();
    },
    rememberBucketRegion: (rememberedConnectionId, bucket, region) => {
      snapshot = rememberMockBucketRegion(snapshot, rememberedConnectionId, bucket, region);
      emitSnapshot();
      return currentSnapshot();
    },
    pushReport: (kind, summary) => {
      operationSequence += 1;
      const report = makeReport(kind, summary, operationSequence);
      reports = [report, ...reports];
      emitReports();
      return report;
    },
    setDownloadPreferences: (directory, alwaysAsk) => {
      snapshot = setMockDownloadPreferences(snapshot, directory, alwaysAsk);
      emitSnapshot();
      return currentSnapshot();
    },
    setRowSoftCeiling: (ceiling) => {
      snapshot = setMockRowSoftCeiling(snapshot, ceiling);
      emitSnapshot();
      return currentSnapshot();
    },
    setVerboseLogging: (verbose) => {
      snapshot = setMockVerboseLogging(snapshot, verbose);
      emitSnapshot();
      return currentSnapshot();
    },
    updateTab: (tab) => {
      state = upsertMockTabState(state, tab);
      emitSnapshot();
      return state;
    },
    closeTab: (closedTabId) => {
      state = closeMockTabState(state, closedTabId);
      emitSnapshot();
      return state;
    },
    setLayout: (layout) => {
      state = setMockLayoutState(state, layout);
      emitSnapshot();
      return state;
    },
    onTransfersChanged: (callback) => transferListeners.subscribe(callback, [...transfers]),
    onReportsChanged: (callback) => reportListeners.subscribe(callback, [...reports]),
    onSnapshotChanged: (callback) => snapshotListeners.subscribe(callback),
  };
}
