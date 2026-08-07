import { describe, expect, it } from "vitest";
import type {
  BrowseTabState,
  ConnectionId,
  ListPrefixResult,
  NormalizedError,
  ObjectRow,
  TabId,
} from "../../../../shared/types.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import {
  loadingPrefixObjectPage,
  prefixRefreshFailureState,
  prefixRefreshOptions,
  prefixStateUpdateFailedObjectPage,
  refreshedPrefixObjectPage,
  refreshedPrefixTab,
  restoredPrefixTab,
} from "./prefixRefreshState.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;
const row: ObjectRow = {
  id: "object:docs/report.txt",
  type: "object",
  key: "docs/report.txt",
  displayName: "report.txt",
  size: 128,
};

describe("prefixRefreshState", () => {
  it("derives default region retry source from the refreshed tab", () => {
    expect(prefixRefreshOptions(tab(), {})).toEqual({
      source: {
        tabId,
        connectionId,
        bucket: "example-backups",
        prefix: "docs/",
      },
    });

    const source = { tabId, connectionId, bucket: "other", prefix: "" };
    expect(
      prefixRefreshOptions(tab(), {
        source,
        regionAdoptionAttempted: true,
        staleStatus: "Path changed.",
      }),
    ).toEqual({
      source,
      regionAdoptionAttempted: true,
      staleStatus: "Path changed.",
    });
  });

  it("marks the current page as loading without dropping rows", () => {
    expect(loadingPrefixObjectPage(objectPage([row]))).toEqual({
      ...objectPage([row]),
      loading: true,
      status: "Loading prefix.",
    });
  });

  it("builds refreshed object pages and row-soft-ceiling status", () => {
    expect(refreshedPrefixObjectPage(listResult({ isTruncated: false }), false)).toEqual({
      rows: [row],
      continuationToken: "next-token",
      isTruncated: false,
      loading: false,
      status: "Loaded docs.",
      fullyLoaded: true,
    });
    expect(refreshedPrefixObjectPage(listResult({ isTruncated: true }), true)).toEqual({
      rows: [row],
      continuationToken: "next-token",
      isTruncated: true,
      loading: false,
      status: "Loaded 1 rows; row soft ceiling reached.",
      fullyLoaded: false,
    });
  });

  it("clears selection when deriving the persisted refreshed tab", () => {
    expect(
      refreshedPrefixTab(
        tab({
          loaded: false,
          selectedKeys: ["docs/report.txt"],
          selectedRowIds: ["object:docs/report.txt"],
        }),
      ),
    ).toEqual({
      ...tab({
        loaded: false,
        selectedKeys: ["docs/report.txt"],
        selectedRowIds: ["object:docs/report.txt"],
      }),
      loaded: true,
      selectedKeys: [],
      selectedRowIds: [],
    });
  });

  it("reconciles restored selection with rows returned by the provider", () => {
    expect(
      restoredPrefixTab(
        tab({
          loaded: false,
          selectedKeys: ["docs/report.txt", "docs/missing.txt"],
          selectedRowIds: ["object:docs/report.txt", "object:docs/missing.txt"],
        }),
        [row],
      ),
    ).toEqual({
      ...tab({ loaded: false }),
      loaded: true,
      selectedKeys: ["docs/report.txt"],
      selectedRowIds: ["object:docs/report.txt"],
    });
  });

  it("rebuilds legacy restored row ids from selected keys", () => {
    expect(
      restoredPrefixTab(
        tab({
          loaded: false,
          selectedKeys: ["docs/report.txt"],
          selectedRowIds: [],
        }),
        [row],
      ),
    ).toMatchObject({
      loaded: true,
      selectedKeys: ["docs/report.txt"],
      selectedRowIds: ["object:docs/report.txt"],
    });
  });

  it("builds prefix state update and load failure statuses", () => {
    expect(prefixStateUpdateFailedObjectPage(objectPage(), new Error("Config locked."))).toEqual({
      ...objectPage(),
      loading: false,
      status: "Prefix state update failed: Config locked.",
    });

    const normalized: NormalizedError = {
      category: "access-denied",
      title: "Access denied",
      message: "Provider denied list.",
      hint: "Check bucket policy.",
    };
    expect(prefixRefreshFailureState(normalized)).toEqual({
      normalized,
      status: "Provider denied list.",
    });
    expect(prefixRefreshFailureState(new Error("Network unavailable."))).toEqual({
      normalized: undefined,
      status: "Network unavailable.",
    });
    expect(prefixRefreshFailureState("provider failed")).toEqual({
      normalized: undefined,
      status: "Prefix load failed.",
    });
  });
});

function tab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: tabId,
    connectionId,
    bucket: "example-backups",
    prefix: "docs/",
    filterText: "",
    selectedKeys: [],
    selectedRowIds: [],
    loaded: true,
    historyBack: [],
    historyForward: [],
    ...overrides,
  };
}

function objectPage(rows: ObjectRow[] = []): ObjectPageState {
  return {
    rows,
    isTruncated: false,
    loading: false,
    status: "Ready.",
    fullyLoaded: true,
  };
}

function listResult(overrides: Partial<ListPrefixResult> = {}): ListPrefixResult {
  return {
    bucket: "example-backups",
    prefix: "docs/",
    rows: [row],
    continuationToken: "next-token",
    isTruncated: false,
    loadedCount: 1,
    statusMessage: "Loaded docs.",
    ...overrides,
  };
}
