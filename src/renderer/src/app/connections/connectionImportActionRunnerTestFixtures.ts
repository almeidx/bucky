import type {
  ConnectionId,
  ConnectionMetadata,
  ImportCandidate,
  RendererSnapshot,
} from "../../../../shared/types.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";

export const awsCandidate = candidate({
  id: "aws:prod",
  displayName: "AWS prod",
  endpoint: "https://s3.amazonaws.com",
});
export const httpCandidate = candidate({
  id: "rclone:local",
  source: "rclone",
  displayName: "Local object store",
  endpoint: "http://127.0.0.1:9000",
});

export function connection(overrides: Partial<ConnectionMetadata> = {}): ConnectionMetadata {
  return {
    id: "connection-1" as ConnectionId,
    displayName: "AWS",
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
    status: "unverified",
    secretStorage: "keyring",
    createdAt: "2026-06-22T00:00:00.000Z",
    updatedAt: "2026-06-22T00:00:00.000Z",
    ...overrides,
  };
}

export function rendererSnapshot(connections: ConnectionMetadata[]): RendererSnapshot {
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
      activeTabId: undefined,
      tabs: [],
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

export function objectPage(): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: false,
    status: "Ready.",
    fullyLoaded: true,
  };
}

function candidate(overrides: Partial<ImportCandidate> = {}): ImportCandidate {
  return {
    id: "aws:default",
    source: "aws",
    profileName: "default",
    displayName: "AWS default",
    endpoint: "https://s3.amazonaws.com",
    hasSecret: true,
    ...overrides,
  };
}
