import type {
  AppState,
  BrowseTabState,
  ConnectionId,
  ConnectionMetadata,
  NormalizedError,
  TabId,
} from "../../../../shared/types.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";

export const connectionId = "connection-1" as ConnectionId;
export const tabId = "tab-1" as TabId;

export function retryTab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    bucket: "example-backups",
    connectionId,
    filterText: "",
    id: tabId,
    loaded: true,
    prefix: "logs/",
    selectedKeys: [],
    ...overrides,
  };
}

export function connection(overrides: Partial<ConnectionMetadata> = {}): ConnectionMetadata {
  return {
    acceptedHttpWarning: true,
    acceptedTlsWarning: false,
    addressing: "virtual",
    bucketRegions: { "archive-bucket": "us-west-1" },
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

export function regionError(overrides: Partial<NormalizedError> = {}): NormalizedError {
  return {
    category: "region-mismatch",
    correctRegion: "eu-west-1",
    hint: "Adopt the detected bucket region.",
    message: "The bucket appears to live in a different region.",
    title: "Bucket region mismatch",
    ...overrides,
  };
}

export function makeState(activeTab: BrowseTabState): AppState {
  return {
    activeTabId: activeTab.id,
    layout: {
      diagnosticsOpen: false,
      inspectorOpen: true,
      transferDrawerOpen: false,
    },
    recentReports: [],
    schemaVersion: 1,
    tabs: [activeTab],
  };
}

export function objectPage(): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: true,
    status: "Loading prefix.",
    fullyLoaded: false,
  };
}
