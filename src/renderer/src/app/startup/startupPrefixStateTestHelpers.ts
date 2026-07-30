import type {
  BrowseTabState,
  ConnectionId,
  ConnectionMetadata,
  NormalizedError,
  ObjectRow,
  RendererSnapshot,
  TabId,
} from "../../../../shared/types.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";

export const connectionId = "connection-1" as ConnectionId;
export const tabId = "tab-1" as TabId;

const row: ObjectRow = {
  id: "object:logs/report.txt",
  type: "object",
  key: "logs/report.txt",
  displayName: "report.txt",
  size: 256,
};

export const regionError: NormalizedError = {
  category: "region-mismatch",
  correctRegion: "eu-west-1",
  hint: "Adopt the detected bucket region.",
  message: "The bucket appears to live in a different region.",
  title: "Bucket region mismatch",
};

export function tab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: tabId,
    connectionId,
    bucket: "example-backups",
    prefix: "logs/",
    filterText: "",
    selectedKeys: [],
    selectedRowIds: [],
    loaded: false,
    ...overrides,
  };
}

export function objectPage(overrides: Partial<ObjectPageState> = {}): ObjectPageState {
  return {
    rows: [row],
    continuationToken: "next-token",
    isTruncated: true,
    loading: true,
    status: "Loading prefix.",
    fullyLoaded: false,
    ...overrides,
  };
}

export function connection(overrides: Partial<ConnectionMetadata> = {}): ConnectionMetadata {
  return {
    acceptedHttpWarning: true,
    acceptedTlsWarning: false,
    addressing: "virtual",
    bucketRegions: {},
    createdAt: "2026-06-06T00:00:00.000Z",
    displayName: "AWS",
    endpoint: "https://s3.amazonaws.com",
    id: connectionId,
    maskedAccessKeyId: "AKIA...TEST",
    pinnedBuckets: ["example-backups"],
    provider: "aws-s3",
    region: "us-east-1",
    secretStorage: "keyring",
    skipTlsVerify: false,
    status: "verified",
    updatedAt: "2026-06-06T00:00:00.000Z",
    ...overrides,
  };
}

export function snapshot(connections: ConnectionMetadata[]): RendererSnapshot {
  const activeTab = tab();
  return {
    capabilities: {
      desktopIntegration: "electron-shell",
      importAwsReadable: true,
      importRcloneReadable: true,
      keyringAvailable: true,
      warnings: [],
    },
    config: {
      alwaysAskDownloadDirectory: false,
      connections,
      rowSoftCeiling: 1000,
      schemaVersion: 1,
      verboseLogging: false,
    },
    diagnostics: [],
    state: {
      activeTabId: activeTab.id,
      layout: {
        diagnosticsOpen: false,
        inspectorOpen: true,
        transferDrawerOpen: false,
      },
      recentReports: [],
      schemaVersion: 1,
      tabs: [activeTab],
    },
    transfers: [],
  };
}
