import type {
  BrowseTabState,
  ConnectionId,
  HeadObjectDetails,
  PreviewResult,
  TabId,
} from "../../../../../shared/types.js";
import type { DialogSource } from "../../../state/dialogSources.js";
import type { ObjectPageState } from "../../../state/objectPageStore.js";

export const connectionId = "connection-1" as ConnectionId;
export const tabId = "tab-1" as TabId;
export const objectSource = {
  tabId,
  connectionId,
  bucket: "example-backups",
  prefix: "reports/",
} satisfies DialogSource;

export function activeTab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: tabId,
    connectionId,
    bucket: "example-backups",
    prefix: "reports/",
    filterText: "",
    selectedKeys: [],
    selectedRowIds: [],
    loaded: true,
    historyBack: [],
    historyForward: [],
    ...overrides,
  };
}

export function objectDetails(patch: Partial<HeadObjectDetails> = {}): HeadObjectDetails {
  return {
    bucket: "example-backups",
    checksum: { sha256: "abc123" },
    contentDisposition: undefined,
    contentEncoding: undefined,
    contentType: "application/json",
    detectedRegion: "us-east-1",
    escapedKey: "reports/manifest.json",
    etag: "3fb17d47-1",
    key: "reports/manifest.json",
    lastModified: "2026-06-22T00:00:00.000Z",
    metadata: { owner: "ops" },
    s3Uri: "s3://example-backups/reports/manifest.json",
    size: 3481,
    storageClass: "Standard",
    tags: { env: "prod" },
    ...patch,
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

export function previewResult(): PreviewResult {
  return {
    bytesFetched: 2,
    contentType: "application/json",
    kind: "text",
    text: "{}",
    title: "manifest.json",
  };
}
