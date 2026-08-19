import { vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState, TabId } from "../../../../shared/types.js";
import { connectionId, makeState } from "../../test/appTestHarness.js";

type ListPrefix = BuckyApi["listPrefix"];

export function stateWithSecondTab(second: BrowseTabState) {
  const state = makeState();
  const active = state.tabs[0]!;
  state.tabs = [active, second];
  return state;
}

export function stateWithDbSnapshotsTab(patch: Partial<BrowseTabState> = {}) {
  return stateWithSecondTab(dbSnapshotsTab(patch));
}

export function bucketObjectListPrefix() {
  return vi.fn<ListPrefix>(async (request) => ({
    bucket: request.bucket,
    prefix: request.prefix,
    rows: [
      {
        id: `object:${request.bucket}.txt`,
        type: "object" as const,
        key: `${request.bucket}.txt`,
        displayName: `${request.bucket}.txt`,
        size: 10,
      },
    ],
    isTruncated: false,
    loadedCount: 1,
    statusMessage: "End of prefix.",
  }));
}

export function connectionShellTab(patch: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: "tab_second" as TabId,
    connectionId,
    prefix: "",
    filterText: "",
    selectedKeys: [],
    loaded: false,
    ...patch,
  };
}

export function dbSnapshotsTab(patch: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: "tab_second" as TabId,
    connectionId,
    bucket: "db-snapshots",
    prefix: "",
    filterText: "",
    selectedKeys: [],
    loaded: false,
    ...patch,
  };
}

export function logsArchiveTab(patch: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: "tab_third" as TabId,
    connectionId,
    bucket: "logs",
    prefix: "archive/",
    filterText: "",
    selectedKeys: [],
    loaded: false,
    ...patch,
  };
}
