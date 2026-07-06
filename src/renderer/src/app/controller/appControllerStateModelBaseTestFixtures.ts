import type { BrowseTabState, ConnectionId, ObjectRow, TabId } from "../../../../shared/types.js";

export const connectionId = "connection-1" as ConnectionId;
export const tabId = "tab-1" as TabId;

export const objectRow: ObjectRow = {
  id: "object:docs/report.txt",
  type: "object",
  key: "docs/report.txt",
  displayName: "report.txt",
  size: 1024,
};

export function activeTab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: tabId,
    connectionId,
    bucket: "example-backups",
    prefix: "docs/",
    filterText: "",
    sort: { column: "name", direction: "asc", complete: true },
    selectedKeys: [objectRow.key],
    selectedRowIds: [objectRow.id],
    loaded: true,
    historyBack: [],
    historyForward: [],
    ...overrides,
  };
}
