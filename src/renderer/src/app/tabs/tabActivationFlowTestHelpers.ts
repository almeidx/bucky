import { vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type {
  AppState,
  BrowseTabState,
  RendererSnapshot,
  TabId,
} from "../../../../shared/types.js";
import { connectionId, makeState } from "../../test/appTestHarness.js";

export type ListPrefixRequest = Parameters<BuckyApi["listPrefix"]>[0];
export type ListPrefix = BuckyApi["listPrefix"];
export type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;

export function dbSnapshotsTab(): BrowseTabState {
  return restoredBucketTab("tab_second", "db-snapshots", "nightly/");
}

export function logsTab(): BrowseTabState {
  return restoredBucketTab("tab_third", "logs", "archive/");
}

export function connectionShellTab(): BrowseTabState {
  return {
    id: "tab_shell" as TabId,
    connectionId,
    prefix: "",
    filterText: "",
    selectedKeys: [],
    loaded: false,
  };
}

export function noConnectionShellTab(): BrowseTabState {
  return {
    id: "tab_shell" as TabId,
    prefix: "",
    filterText: "",
    selectedKeys: [],
    selectedRowIds: [],
    loaded: false,
    historyBack: [],
    historyForward: [],
  };
}

export function stateWithRestoredTabs(...restoredTabs: BrowseTabState[]) {
  const state = makeState();
  const active = state.tabs[0]!;
  state.tabs = [active, ...restoredTabs];
  return { active, state };
}

export function withActiveTab(state: AppState, tab: BrowseTabState): AppState {
  return { ...state, activeTabId: tab.id };
}

export function withSwitchedTab(state: AppState, tab: BrowseTabState): AppState {
  return { ...withActiveTab(state, tab), tabs: [...state.tabs, tab] };
}

export function snapshotListenerCapture() {
  let listener: ((snapshot: RendererSnapshot) => void) | undefined;
  return {
    onSnapshotChanged: vi.fn<BuckyApi["onSnapshotChanged"]>((callback) => {
      listener = callback;
      return () => undefined;
    }),
    get captured(): boolean {
      return listener !== undefined;
    },
    push(snapshot: RendererSnapshot): void {
      listener?.(snapshot);
    },
  };
}

export function nightlyDbPrefixResult(): ListPrefixResult {
  return objectPrefixResult({
    bucket: "db-snapshots",
    prefix: "nightly/",
    key: "nightly/db.sql",
    displayName: "db.sql",
    size: 2048,
  });
}

export function manifestPrefixResult(): ListPrefixResult {
  return objectPrefixResult({
    bucket: "example-backups",
    prefix: "",
    key: "manifest.json",
    displayName: "manifest.json",
    size: 3481,
  });
}

export function bucketObjectListPrefix() {
  return vi.fn<ListPrefix>(async (request) => bucketObjectPrefixResult(request));
}

export function bucketObjectPrefixResult(request: ListPrefixRequest): ListPrefixResult {
  return objectPrefixResult({
    bucket: request.bucket,
    prefix: request.prefix,
    key: `${request.bucket}.txt`,
    displayName: `${request.bucket}.txt`,
    size: 10,
  });
}

export function objectPrefixResult(input: {
  bucket: string;
  prefix: string;
  key: string;
  displayName: string;
  size: number;
}): ListPrefixResult {
  return {
    bucket: input.bucket,
    prefix: input.prefix,
    rows: [
      {
        id: `object:${input.key}`,
        type: "object",
        key: input.key,
        displayName: input.displayName,
        size: input.size,
      },
    ],
    isTruncated: false,
    loadedCount: 1,
    statusMessage: "End of prefix.",
  };
}

function restoredBucketTab(id: string, bucket: string, prefix: string): BrowseTabState {
  return {
    id: id as TabId,
    connectionId,
    bucket,
    prefix,
    filterText: "",
    selectedKeys: [],
    loaded: false,
  };
}
