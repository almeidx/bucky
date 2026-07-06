import type {
  BrowseTabState,
  ConnectionId,
  ListPrefixResult,
  ObjectRow,
  TabId,
} from "../../../../shared/types.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";

export const connectionId = "connection-1" as ConnectionId;
export const tabId = "tab-1" as TabId;

export const existingRow: ObjectRow = {
  id: "object:logs/existing.log",
  type: "object",
  key: "logs/existing.log",
  displayName: "existing.log",
};

export const nextRow: ObjectRow = {
  id: "object:logs/next.log",
  type: "object",
  key: "logs/next.log",
  displayName: "next.log",
};

export function objectPage(overrides: Partial<ObjectPageState> = {}): ObjectPageState {
  return {
    rows: [existingRow],
    continuationToken: "page-2",
    isTruncated: true,
    loading: false,
    status: "Loaded first page.",
    fullyLoaded: false,
    ...overrides,
  };
}

export function listResult(overrides: Partial<ListPrefixResult> = {}): ListPrefixResult {
  return {
    bucket: "example-backups",
    prefix: "logs/",
    rows: [nextRow],
    isTruncated: false,
    loadedCount: 2,
    statusMessage: "End of prefix.",
    ...overrides,
  };
}

export function tab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: tabId,
    connectionId,
    bucket: "example-backups",
    prefix: "logs/",
    filterText: "",
    selectedKeys: [],
    selectedRowIds: [],
    loaded: true,
    ...overrides,
  };
}
