import type { BuckyApi } from "../../../preload/api.js";
import type {
  AppState,
  BrowseTabState,
  ConnectionId,
  OperationId,
  OperationReport,
  RendererSnapshot,
  TabId,
} from "../../../shared/types.js";

export const connectionId = "conn_test" as ConnectionId;
export const tabId = "tab_test" as TabId;

export function makeOperationReport(id: string, kind: OperationReport["kind"]): OperationReport {
  return {
    id: id as OperationId,
    kind,
    status: "queued",
    createdAt: "2026-06-06T00:00:00.000Z",
    updatedAt: "2026-06-06T00:00:00.000Z",
    summary: `${kind} queued.`,
    itemCount: 0,
    succeeded: 0,
    failed: 0,
    canceled: 0,
    details: [],
  };
}

export function makeState(
  patch: Partial<BrowseTabState> = {},
  layoutPatch: Partial<AppState["layout"]> = {},
): AppState {
  const tab: BrowseTabState = {
    id: tabId,
    connectionId,
    bucket: "example-backups",
    prefix: "",
    filterText: "",
    selectedKeys: [],
    loaded: false,
    ...patch,
  };
  return {
    schemaVersion: 1,
    activeTabId: tab.id,
    tabs: [tab],
    layout: {
      inspectorOpen: true,
      transferDrawerOpen: true,
      diagnosticsOpen: false,
      ...layoutPatch,
    },
    recentReports: [],
  };
}

export function makeSnapshot(state: AppState): RendererSnapshot {
  return {
    config: {
      schemaVersion: 1,
      rowSoftCeiling: 250_000,
      alwaysAskDownloadDirectory: false,
      verboseLogging: false,
      connections: [
        {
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
          createdAt: "2026-06-06T00:00:00.000Z",
          updatedAt: "2026-06-06T00:00:00.000Z",
        },
      ],
    },
    state,
    capabilities: {
      keyringAvailable: true,
      importAwsReadable: true,
      importRcloneReadable: false,
      desktopIntegration: "electron-shell",
      warnings: [],
    },
    diagnostics: [],
    transfers: [],
  };
}

export function makeActiveTabSwitchSnapshot(initialState: AppState): RendererSnapshot {
  const primaryTab = initialState.tabs[0]!;
  const secondTab: BrowseTabState = {
    ...primaryTab,
    id: "tab_second" as TabId,
    prefix: "archive/",
    selectedKeys: [],
    selectedRowIds: [],
    loaded: false,
  };
  return makeSnapshot({
    ...initialState,
    activeTabId: secondTab.id,
    tabs: [primaryTab, secondTab],
  });
}

export function makeManifestDetails(): Awaited<ReturnType<BuckyApi["headObject"]>> {
  return {
    bucket: "example-backups",
    key: "manifest.json",
    escapedKey: "manifest.json",
    s3Uri: "s3://example-backups/manifest.json",
    size: 3481,
    lastModified: "2026-06-05T03:15:00.000Z",
    etag: "3fb17d47-1",
    checksum: { sha256: "abc123" },
    storageClass: "Standard",
    contentType: "application/json",
    contentDisposition: "",
    contentEncoding: "",
    cacheControl: "",
    metadata: { owner: "ops" },
    detectedRegion: "us-east-1",
  };
}
