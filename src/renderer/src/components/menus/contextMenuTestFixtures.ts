import type {
  BrowseTabState,
  BucketSummary,
  ConnectionId,
  ObjectRow,
  TabId,
} from "../../../../shared/types.js";
import type { ConnectionDialogSource, DialogSource } from "../../state/dialogSources.js";
import type { BucketContextMenuState, ContextMenuState } from "../../state/contextMenuStore.js";

export const connectionId = "connection-1" as ConnectionId;
export const tabId = "tab-1" as TabId;
export const objectSource: DialogSource = {
  tabId,
  connectionId,
  bucket: "example-backups",
  prefix: "logs/",
};
export const bucketSource: ConnectionDialogSource = { tabId, connectionId };

export function objectMenu(): ContextMenuState {
  return {
    x: 120,
    y: 240,
    source: objectSource,
    rows: [objectRow()],
  };
}

export function bucketMenu(): BucketContextMenuState {
  return {
    x: 120,
    y: 240,
    bucket: bucket(),
    source: bucketSource,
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

export function objectRow(): ObjectRow {
  return {
    id: "object:logs/app.json",
    type: "object",
    key: "logs/app.json",
    displayName: "app.json",
    size: 100,
    lastModified: "2026-06-22T00:00:00.000Z",
    etag: '"app"',
    storageClass: "STANDARD",
  };
}

export function bucket(): BucketSummary {
  return {
    name: "example-backups",
    status: "verified",
    manuallyPinned: false,
  };
}
