import type {
  BrowseTabState,
  ConnectionId,
  ConnectionMetadata,
  RendererSnapshot,
  TabId,
  ValidationResult,
} from "../../../../shared/types.js";

export const connectionId = "connection-1" as ConnectionId;
export const tabId = "tab-1" as TabId;
export const validation: ValidationResult = {
  ok: true,
  checkedAt: "2026-06-22T00:00:00.000Z",
  message: "Connected.",
};

export function connectionMetadata(
  overrides: Partial<ConnectionMetadata> = {},
): ConnectionMetadata {
  return {
    id: connectionId,
    displayName: "AWS",
    provider: "aws-s3",
    endpoint: "",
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
  connections: ConnectionMetadata[],
  tab?: BrowseTabState,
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
      activeTabId: tab?.id,
      tabs: tab ? [tab] : [],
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
