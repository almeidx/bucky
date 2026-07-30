import type {
  BrowseTabState,
  ConnectionId,
  RendererConnectionMetadata,
  RendererSnapshot,
  TabId,
} from "../../../../shared/types.js";
import type { DialogState } from "../../state/dialogStore.js";
import type { RegionAdoptionRetryOptions } from "./regionAdoptionActionRunner.js";

export const connectionId = "connection-1" as ConnectionId;
export const tabId = "tab-1" as TabId;

export function retryOptions(): RegionAdoptionRetryOptions {
  return { regionAdoptionAttempted: true };
}

export function regionDialog(
  overrides: Partial<Extract<DialogState, { kind: "region-mismatch" }>> = {},
): Extract<DialogState, { kind: "region-mismatch" }> {
  return {
    kind: "region-mismatch",
    connectionId,
    bucket: "example-backups",
    currentRegion: "us-east-1",
    correctRegion: "eu-west-1",
    retryTab: activeTab(),
    retryPath: undefined,
    ...overrides,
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
    prefix: "logs/",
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
