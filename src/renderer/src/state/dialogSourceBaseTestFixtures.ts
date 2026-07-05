import type {
  AppState,
  BrowseTabState,
  BucketSummary,
  ConnectionId,
  ObjectRow,
  TabId,
} from "../../../shared/types.js";
import type { ConnectionDialogSource, DialogSource } from "./dialogSources.js";

export const connectionId = "connection-1" as ConnectionId;
export const tabId = "tab-1" as TabId;

export const tab: BrowseTabState = {
  id: tabId,
  connectionId,
  bucket: "example-backups",
  prefix: "logs/",
  filterText: "",
  selectedKeys: [],
  loaded: true,
};

export const source: DialogSource = {
  tabId,
  connectionId,
  bucket: "example-backups",
  prefix: "logs/",
};

export const connectionSource: ConnectionDialogSource = { tabId, connectionId };

export const rows: ObjectRow[] = [
  {
    id: "object:logs/manifest.json",
    type: "object",
    key: "logs/manifest.json",
    displayName: "manifest.json",
  },
];

export function tabWith(patch: Partial<BrowseTabState>): BrowseTabState {
  return { ...tab, ...patch };
}

export function makeState(activeTab: BrowseTabState): AppState {
  return {
    schemaVersion: 1,
    activeTabId: activeTab.id,
    tabs: [activeTab],
    layout: {
      inspectorOpen: true,
      transferDrawerOpen: false,
      diagnosticsOpen: false,
    },
    recentReports: [],
  };
}

export function bucketSummary(patch: Partial<BucketSummary> = {}): BucketSummary {
  return {
    name: "example-backups",
    status: "verified",
    manuallyPinned: false,
    ...patch,
  };
}
