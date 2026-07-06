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
  loadingNextPageObjectPage,
  prefetchedNextPageObjectPage,
  prefetchedNextPageRows,
  prefixPrefetchFailureState,
  prefixPrefetchOptions,
} from "./prefixPrefetchState.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;
const existingRow: ObjectRow = {
  id: "object:logs/existing.log",
  type: "object",
  key: "logs/existing.log",
  displayName: "existing.log",
};
const updatedExistingRow: ObjectRow = {
  ...existingRow,
  size: 128,
};
const nextRow: ObjectRow = {
  id: "object:logs/next.log",
  type: "object",
  key: "logs/next.log",
  displayName: "next.log",
};

describe("prefixPrefetchState", () => {
  it("derives stale-check options from the active tab", () => {
    expect(prefixPrefetchOptions(tab())).toEqual({
      source: {
        tabId,
        connectionId,
        bucket: "example-backups",
        prefix: "logs/",
      },
    });
  });

  it("marks the current page as loading the next page without dropping rows", () => {
    expect(loadingNextPageObjectPage(objectPage())).toEqual({
      ...objectPage(),
      loading: true,
      status: "Loading next page.",
    });
  });

  it("merges prefetched rows and builds next-page object pages", () => {
    const rows = prefetchedNextPageRows([existingRow], listResult());

    expect(rows).toEqual([updatedExistingRow, nextRow]);
    expect(prefetchedNextPageObjectPage(rows, listResult({ isTruncated: false }), false)).toEqual({
      rows,
      continuationToken: "next-token",
      isTruncated: false,
      loading: false,
      status: "Loaded next page.",
      fullyLoaded: true,
    });
    expect(prefetchedNextPageObjectPage(rows, listResult({ isTruncated: true }), true)).toEqual({
      rows,
      continuationToken: "next-token",
      isTruncated: true,
      loading: false,
      status: "Loaded 2 rows; row soft ceiling reached.",
      fullyLoaded: false,
    });
  });

  it("builds normalized, Error, and fallback failure states", () => {
    const normalized: NormalizedError = {
      category: "access-denied",
      hint: "Check bucket policy.",
      message: "Provider denied continuation.",
      title: "Access denied",
    };

    expect(prefixPrefetchFailureState(normalized)).toEqual({
      normalized,
      status: "Provider denied continuation.",
    });
    expect(prefixPrefetchFailureState(new Error("Network unavailable."))).toEqual({
      normalized: undefined,
      status: "Network unavailable.",
    });
    expect(prefixPrefetchFailureState("provider failed")).toEqual({
      normalized: undefined,
      status: "Next page load failed.",
    });
  });
});

function tab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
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

function objectPage(): ObjectPageState {
  return {
    rows: [existingRow],
    continuationToken: "page-2",
    isTruncated: true,
    loading: false,
    status: "Loaded first page.",
    fullyLoaded: false,
  };
}

function listResult(overrides: Partial<ListPrefixResult> = {}): ListPrefixResult {
  return {
    bucket: "example-backups",
    prefix: "logs/",
    rows: [updatedExistingRow, nextRow],
    continuationToken: "next-token",
    isTruncated: false,
    loadedCount: 2,
    statusMessage: "Loaded next page.",
    ...overrides,
  };
}
