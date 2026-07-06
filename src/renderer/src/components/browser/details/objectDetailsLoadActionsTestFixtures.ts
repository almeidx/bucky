import type {
  BrowseTabState,
  ConnectionId,
  HeadObjectDetails,
  NormalizedError,
  TabId,
} from "../../../../../shared/types.js";
import type { DialogSource } from "../../../state/dialogSources.js";
import type { ObjectPageState } from "../../../state/objectPageStore.js";

export const connectionId = "connection-1" as ConnectionId;
export const tabId = "tab-1" as TabId;
export const bucket = "example-backups";
export const key = "manifest.json";

export function source(): DialogSource {
  return {
    tabId,
    connectionId,
    bucket,
    prefix: "",
  };
}

export function activeTabForSource(patch: Partial<BrowseTabState> = {}): BrowseTabState {
  return activeTab({
    id: tabId,
    connectionId,
    bucket,
    prefix: "",
    ...patch,
  });
}

export function activeTab(patch: Partial<BrowseTabState>): BrowseTabState {
  return {
    id: "tab-any" as TabId,
    prefix: "",
    filterText: "",
    selectedKeys: [],
    selectedRowIds: [],
    loaded: true,
    historyBack: [],
    historyForward: [],
    ...patch,
  };
}

export function objectDetails(): HeadObjectDetails {
  return {
    bucket,
    key,
    escapedKey: key,
    s3Uri: `s3://${bucket}/${key}`,
    size: 3481,
    contentType: "application/json",
    metadata: {},
  };
}

export function normalizedError(
  category: NormalizedError["category"],
  message: string,
): NormalizedError {
  return {
    category,
    title: "Provider error",
    message,
    hint: "Try again.",
  };
}

export function objectPage(): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: true,
    status: "Loading details...",
    fullyLoaded: false,
  };
}
