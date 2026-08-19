import type {
  BrowseTabState,
  ConnectionId,
  RendererConnectionMetadata,
  RendererSnapshot,
  TabId,
} from "../../../../shared/types.js";
import type { ConnectionDialogSource } from "../../state/dialogSources.js";
import type { DialogState } from "../../state/dialogStore.js";

export const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;
export const source: ConnectionDialogSource = { tabId, connectionId };

export function manualBucketDialog(
  bucket: string,
): Extract<DialogState, { kind: "manual-bucket" }> {
  return {
    kind: "manual-bucket",
    bucket,
    origin: "sidebar",
    source,
  };
}

export function connection(
  overrides: Partial<RendererConnectionMetadata> = {},
): RendererConnectionMetadata {
  return {
    id: connectionId,
    displayName: "AWS",
    provider: "aws-s3",
    endpoint: "https://s3.amazonaws.com",
    region: "us-east-1",
    addressing: "virtual",
    maskedAccessKeyId: "AKIA...TEST",
    skipTlsVerify: false,
    acceptedHttpWarning: true,
    acceptedTlsWarning: false,
    pinnedBuckets: ["example-backups"],
    bucketRegions: {},
    status: "verified",
    secretStorage: "keyring",
    createdAt: "2026-06-22T00:00:00.000Z",
    updatedAt: "2026-06-22T00:00:00.000Z",
    ...overrides,
  };
}

export function activeTab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: tabId,
    connectionId,
    bucket: "example-backups",
    prefix: "",
    filterText: "",
    selectedKeys: [],
    selectedRowIds: [],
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
    state: {
      schemaVersion: 1,
      activeTabId: tab.id,
      tabs: [tab],
      layout: {
        diagnosticsOpen: false,
        inspectorOpen: true,
        transferDrawerOpen: false,
      },
      recentReports: [],
    },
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
