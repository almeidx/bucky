import { vi } from "vitest";
import type {
  BrowseTabState,
  BucketSummary,
  ConnectionId,
  ObjectRow,
  TabId,
} from "../../../../../shared/types.js";
import type { ConnectionDialogSource, DialogSource } from "../../../state/dialogSources.js";
import { createBrowserNavigationActions } from "./browserNavigationActions.js";
import type { BrowserNavigationStateActions } from "./browserNavigationState.js";

export const connectionId = "connection-1" as ConnectionId;
export const tabId = "tab-1" as TabId;

type LoadBucketsWithVisibleBucket = (
  connectionId: ConnectionId,
  bucket: string,
  status?: BucketSummary["status"],
  options?: { showErrorNotice?: boolean; source?: ConnectionDialogSource },
) => Promise<void>;
type RefreshPrefix = (
  tab: BrowseTabState,
  options?: { source?: DialogSource; staleStatus?: string },
) => Promise<void>;

export function createHarness(
  options: {
    activeTab?: BrowseTabState;
    updateNavigationState?: BrowserNavigationStateActions["updateNavigationState"];
  } = {},
) {
  const activeTab = "activeTab" in options ? options.activeTab : tab();
  const clearBrowserSelection = vi.fn<() => void>();
  const loadBucketsWithVisibleBucket = vi.fn<LoadBucketsWithVisibleBucket>(async () => undefined);
  const loadInspector = vi.fn<(key: string, includeTags?: boolean) => Promise<void>>(
    async () => undefined,
  );
  const refreshPrefix = vi.fn<RefreshPrefix>(async () => undefined);
  const updateNavigationState = vi.fn<BrowserNavigationStateActions["updateNavigationState"]>(
    options.updateNavigationState ?? (async () => true),
  );
  const actions = createBrowserNavigationActions({
    cleanupActions: { clearBrowserSelection },
    latestActiveTab: () => activeTab,
    loadBucketsWithVisibleBucket,
    loadInspector,
    navigationStateActions: { updateNavigationState },
    refreshPrefix,
  });

  return {
    actions,
    clearBrowserSelection,
    loadBucketsWithVisibleBucket,
    loadInspector,
    refreshPrefix,
    updateNavigationState,
  };
}

export function tab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: tabId,
    connectionId,
    bucket: "example-backups",
    prefix: "configs/",
    filterText: "",
    selectedKeys: [],
    selectedRowIds: [],
    loaded: true,
    ...overrides,
  };
}

export function source(prefix: string): DialogSource {
  return {
    tabId,
    connectionId,
    bucket: "example-backups",
    prefix,
  };
}

export function prefixRow(key: string): ObjectRow {
  return {
    id: `prefix:${key}`,
    type: "prefix",
    key,
    displayName: key,
  };
}

export function objectRow(key = "configs/manifest.json"): ObjectRow {
  return {
    id: `object:${key}`,
    type: "object",
    key,
    displayName: "manifest.json",
  };
}
