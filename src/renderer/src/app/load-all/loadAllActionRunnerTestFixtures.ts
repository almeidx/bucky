import type { BrowseTabState, ConnectionId, ObjectRow, TabId } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DialogState } from "../../state/dialogStore.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";

export const connectionId = "connection-1" as ConnectionId;
export const tabId = "tab-1" as TabId;
export const source: DialogSource = {
  tabId,
  connectionId,
  bucket: "example-backups",
  prefix: "logs/",
};

export function loadAllDialog(
  overrides: Partial<Extract<DialogState, { kind: "load-all" }>> = {},
): Extract<DialogState, { kind: "load-all" }> {
  return {
    kind: "load-all",
    source,
    reason: "manual",
    estimate: {
      estimatedObjects: 1,
      estimatedListRequests: 1,
      estimatedMemoryBytes: 320,
      message: "About 1 object, 1 LIST request, and 320 B RAM may be needed.",
    },
    filterText: "",
    loadedCount: 1,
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

export function objectPage(overrides: Partial<ObjectPageState> = {}): ObjectPageState {
  return {
    rows: [objectRow("logs/a.txt")],
    continuationToken: undefined,
    isTruncated: false,
    loading: false,
    status: "Ready.",
    fullyLoaded: true,
    ...overrides,
  };
}

export function objectRow(key: string): ObjectRow {
  const displayName = key.split("/").at(-1) ?? key;
  return {
    id: key,
    type: "object",
    key,
    displayName,
    size: 100,
    lastModified: "2026-06-22T00:00:00.000Z",
    etag: `"${key}"`,
    storageClass: "STANDARD",
  };
}
