import type {
  AppState,
  BrowseTabState,
  ConnectionId,
  RendererConnectionMetadata,
  RendererSnapshot,
  TabId,
} from "../../../../shared/types.js";
import type { ConnectionSelectionSource } from "../../state/dialogSources.js";
import type { DialogState } from "../../state/dialogStore.js";

export const connectionId = "connection-1" as ConnectionId;
export const fallbackConnectionId = "connection-2" as ConnectionId;
const tabId = "tab-1" as TabId;

export const source: ConnectionSelectionSource = {
  tabId,
  connectionId,
  bucket: "example-backups",
  prefix: "logs/",
};

export function removalDialog(
  removalConnection = connection(),
  removalSource: ConnectionSelectionSource | undefined = source,
  confirmationId = "removal-confirmation-1",
): Extract<DialogState, { kind: "confirm-remove-connection" }> {
  return {
    confirmationId,
    kind: "confirm-remove-connection",
    connection: removalConnection,
    source: removalSource,
  };
}

export function connection(id = connectionId): RendererConnectionMetadata {
  return {
    id,
    displayName: id === connectionId ? "AWS" : "Archive",
    provider: "aws-s3",
    endpoint: "https://s3.amazonaws.com",
    region: "us-east-1",
    addressing: "virtual",
    maskedAccessKeyId: "AKIA...TEST",
    skipTlsVerify: false,
    acceptedHttpWarning: true,
    acceptedTlsWarning: false,
    pinnedBuckets: [],
    bucketRegions: {},
    status: "verified",
    secretStorage: "keyring",
    createdAt: "2026-06-22T00:00:00.000Z",
    updatedAt: "2026-06-22T00:00:00.000Z",
  };
}

export function activeTab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: tabId,
    connectionId,
    bucket: "example-backups",
    prefix: "logs/",
    filterText: "report",
    selectedKeys: ["logs/report.txt"],
    selectedRowIds: ["object:logs/report.txt"],
    loaded: true,
    historyBack: [],
    historyForward: [],
    ...overrides,
  };
}

export function rendererSnapshot(
  connections: RendererConnectionMetadata[],
  tab = activeTab(),
): RendererSnapshot {
  return {
    config: {
      schemaVersion: 1,
      rowSoftCeiling: 1000,
      defaultDownloadDirectory: undefined,
      alwaysAskDownloadDirectory: true,
      verboseLogging: false,
      connections,
    },
    state: appState(tab),
    capabilities: {
      keyringAvailable: true,
      importAwsReadable: true,
      importRcloneReadable: true,
      desktopIntegration: "electron-shell",
      warnings: [],
    },
    diagnostics: [],
    transfers: [],
  };
}

function appState(tab = activeTab()): AppState {
  return {
    schemaVersion: 1,
    activeTabId: tab.id,
    tabs: [tab],
    layout: {
      diagnosticsOpen: false,
      inspectorOpen: true,
      transferDrawerOpen: false,
    },
    recentReports: [],
  };
}
