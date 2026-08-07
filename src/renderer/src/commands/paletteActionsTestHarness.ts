import type {
  BrowseTabState,
  BucketSummary,
  ConnectionId,
  RendererConfig,
  RendererConnectionMetadata,
  RendererSnapshot,
  TabId,
} from "../../../shared/types.js";

export function snapshot({
  connections = [],
  diagnosticsOpen = false,
  inspectorOpen = false,
}: {
  connections?: RendererConnectionMetadata[];
  diagnosticsOpen?: boolean;
  inspectorOpen?: boolean;
} = {}): RendererSnapshot {
  return {
    capabilities: {
      desktopIntegration: "electron-shell",
      importAwsReadable: false,
      importRcloneReadable: false,
      keyringAvailable: true,
      warnings: [],
    },
    config: {
      alwaysAskDownloadDirectory: false,
      connections,
      rowSoftCeiling: 1000,
      schemaVersion: 1,
      verboseLogging: false,
    } satisfies RendererConfig,
    diagnostics: [],
    state: {
      layout: {
        diagnosticsOpen,
        inspectorOpen,
        transferDrawerOpen: false,
      },
      recentReports: [],
      schemaVersion: 1,
      tabs: [],
    },
    transfers: [],
  };
}

export function connection(id: string, displayName: string): RendererConnectionMetadata {
  return {
    acceptedHttpWarning: false,
    acceptedTlsWarning: false,
    addressing: "virtual",
    bucketRegions: {},
    createdAt: "2026-07-02T00:00:00.000Z",
    displayName,
    endpoint: "https://s3.example.com",
    id: connectionId(id),
    lastValidation: undefined,
    maskedAccessKeyId: "AKIA...",
    pinnedBuckets: [],
    provider: "custom",
    region: "us-east-1",
    secretStorage: "keyring",
    skipTlsVerify: false,
    status: "verified",
    updatedAt: "2026-07-02T00:00:00.000Z",
  };
}

export function connectionId(id: string): ConnectionId {
  return id as ConnectionId;
}

export function tab({
  bucket,
  connectionId,
}: {
  bucket?: string;
  connectionId?: ConnectionId;
}): BrowseTabState {
  return {
    bucket,
    connectionId,
    filterText: "",
    id: "tab-1" as TabId,
    loaded: true,
    prefix: "",
    selectedKeys: [],
  };
}

export function bucket(name: string): BucketSummary {
  return {
    manuallyPinned: false,
    name,
    status: "verified",
  };
}

export function objectRow(key: string) {
  return {
    displayName: key,
    id: key,
    key,
    type: "object" as const,
  };
}
