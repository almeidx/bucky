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
  canceledPageListObjectPage,
  cancelingPageListObjectPage,
  cancelPageListFailureObjectPage,
  cancelPageListRequestStatusLabel,
  stalePrefixRefreshObjectPage,
} from "./prefixPageListStatusState.js";
import {
  loadingNextPageObjectPage,
  prefetchedNextPageObjectPage,
  prefetchedNextPageRows,
  prefixPrefetchFailureState,
  prefixPrefetchOptions,
} from "./prefixPrefetchState.js";
import {
  loadingPrefixObjectPage,
  REFRESHING_OBJECTS_STATUS,
  prefixRefreshFailureState,
  prefixRefreshOptions,
  prefixStateUpdateFailedObjectPage,
  refreshedPrefixObjectPage,
  refreshedPrefixTab,
  restoredPrefixTab,
} from "./prefixRefreshState.js";
import type { PageListCancelState } from "../request-guards/requestGuards.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;
const docsRow: ObjectRow = {
  id: "object:docs/report.txt",
  type: "object",
  key: "docs/report.txt",
  displayName: "report.txt",
  size: 128,
};
const existingRow: ObjectRow = {
  id: "object:logs/existing.log",
  type: "object",
  key: "logs/existing.log",
  displayName: "existing.log",
};
const updatedExistingRow: ObjectRow = { ...existingRow, size: 128 };
const nextRow: ObjectRow = {
  id: "object:logs/next.log",
  type: "object",
  key: "logs/next.log",
  displayName: "next.log",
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
    expect(loadingPrefixObjectPage(objectPage({ rows: [docsRow] }))).toEqual({
      ...objectPage({ rows: [docsRow] }),
      loading: true,
      status: REFRESHING_OBJECTS_STATUS,
    });
    expect(
      loadingPrefixObjectPage(objectPage({ loading: true, status: "Loading prefix." })),
    ).toEqual(objectPage({ loading: true, status: "Loading prefix." }));
  });

  it("builds refreshed object pages and row-soft-ceiling status", () => {
    expect(refreshedPrefixObjectPage(listResult({ isTruncated: false }), false)).toEqual({
      rows: [docsRow],
      continuationToken: "next-token",
      isTruncated: false,
      loading: false,
      status: "Loaded docs.",
      fullyLoaded: true,
    });
    expect(refreshedPrefixObjectPage(listResult({ isTruncated: true }), true)).toEqual({
      rows: [docsRow],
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
        [docsRow],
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
        [docsRow],
      ),
    ).toMatchObject({
      loaded: true,
      selectedKeys: ["docs/report.txt"],
      selectedRowIds: ["object:docs/report.txt"],
    });
  });

  it("builds prefix state update failure statuses", () => {
    expect(prefixStateUpdateFailedObjectPage(objectPage(), new Error("Config locked."))).toEqual({
      ...objectPage(),
      loading: false,
      status: "Prefix state update failed: Config locked.",
    });
    expect(
      prefixStateUpdateFailedObjectPage(objectPage(), new Error("Config locked."), "refresh"),
    ).toEqual({
      ...objectPage(),
      loading: false,
      status: "Refresh state update failed: Config locked.",
    });
  });
});

describe("prefixPrefetchState", () => {
  it("derives stale-check options from the active tab", () => {
    expect(prefixPrefetchOptions(tab({ prefix: "logs/" }))).toEqual({
      source: {
        tabId,
        connectionId,
        bucket: "example-backups",
        prefix: "logs/",
      },
    });
  });

  it("marks the current page as loading the next page without dropping rows", () => {
    expect(loadingNextPageObjectPage(prefetchPage())).toEqual({
      ...prefetchPage(),
      loading: true,
      status: "Loading next page.",
    });
  });

  it("merges prefetched rows and builds next-page object pages", () => {
    const rows = prefetchedNextPageRows([existingRow], nextPageListResult());

    expect(rows).toEqual([updatedExistingRow, nextRow]);
    expect(
      prefetchedNextPageObjectPage(rows, nextPageListResult({ isTruncated: false }), false),
    ).toEqual({
      rows,
      continuationToken: "next-token",
      isTruncated: false,
      loading: false,
      status: "Loaded next page.",
      fullyLoaded: true,
    });
    expect(
      prefetchedNextPageObjectPage(rows, nextPageListResult({ isTruncated: true }), true),
    ).toEqual({
      rows,
      continuationToken: "next-token",
      isTruncated: true,
      loading: false,
      status: "Loaded 2 rows; row soft ceiling reached.",
      fullyLoaded: false,
    });
  });
});

describe("prefix page list failure states", () => {
  it.each([
    {
      builder: prefixRefreshFailureState,
      fallbackStatus: "Refresh failed.",
      message: "Provider denied list.",
      name: "refresh",
    },
    {
      builder: prefixPrefetchFailureState,
      fallbackStatus: "Next page load failed.",
      message: "Provider denied continuation.",
      name: "prefetch",
    },
  ])(
    "builds normalized, Error, and fallback $name failure states",
    ({ builder, fallbackStatus, message }) => {
      const normalized: NormalizedError = {
        category: "access-denied",
        hint: "Check bucket policy.",
        message,
        title: "Access denied",
      };

      expect(builder(normalized)).toEqual({ normalized, status: message });
      expect(builder(new Error("Network unavailable."))).toEqual({
        normalized: undefined,
        status: "Network unavailable.",
      });
      expect(builder("provider failed")).toEqual({
        normalized: undefined,
        status: fallbackStatus,
      });
    },
  );
});

describe("prefixPageListStatusState", () => {
  it.each([
    {
      canceledStatus: "Prefix load canceled.",
      cancelingStatus: "Canceling prefix load.",
      kind: "refresh" as const,
      label: "Cancel prefix load",
    },
    {
      canceledStatus: "Next page load canceled.",
      cancelingStatus: "Canceling next page load.",
      kind: "prefetch" as const,
      label: "Cancel next page load",
    },
  ])(
    "builds $kind cancel labels, in-flight, and canceled statuses",
    ({ canceledStatus, cancelingStatus, kind, label }) => {
      expect(cancelPageListRequestStatusLabel(cancelState(kind))).toBe(label);
      expect(cancelingPageListObjectPage(statusPage(), cancelState(kind))).toMatchObject({
        loading: true,
        status: cancelingStatus,
      });
      expect(canceledPageListObjectPage(statusPage(), cancelState(kind))).toMatchObject({
        loading: false,
        status: canceledStatus,
      });
    },
  );

  it("builds failed cancel and stale prefix refresh object-page statuses", () => {
    expect(
      cancelPageListFailureObjectPage(
        statusPage(),
        "Cancel next page load",
        new Error("Request already finished."),
      ),
    ).toMatchObject({
      loading: true,
      status: "Cancel next page load failed: Request already finished.",
    });
    expect(stalePrefixRefreshObjectPage(statusPage())).toMatchObject({
      loading: false,
      status: "Prefix context changed. Refresh again to continue.",
    });
    expect(stalePrefixRefreshObjectPage(statusPage(), "Bucket changed.")).toMatchObject({
      loading: false,
      status: "Bucket changed.",
    });
  });

  it("describes cancellation as a refresh when existing rows stay visible", () => {
    const current = statusPage({ rows: [existingRow] });
    const refreshCancel = cancelState("refresh");

    expect(cancelingPageListObjectPage(current, refreshCancel)).toMatchObject({
      loading: true,
      status: "Canceling refresh.",
    });
    expect(canceledPageListObjectPage(current, refreshCancel)).toMatchObject({
      loading: false,
      status: "Refresh canceled.",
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

function objectPage(overrides: Partial<ObjectPageState> = {}): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: false,
    status: "Ready.",
    fullyLoaded: true,
    ...overrides,
  };
}

function prefetchPage(): ObjectPageState {
  return objectPage({
    rows: [existingRow],
    continuationToken: "page-2",
    isTruncated: true,
    status: "Loaded first page.",
    fullyLoaded: false,
  });
}

function statusPage(overrides: Partial<ObjectPageState> = {}): ObjectPageState {
  return objectPage({
    continuationToken: "next-token",
    isTruncated: true,
    loading: true,
    status: "Loading prefix.",
    fullyLoaded: false,
    ...overrides,
  });
}

function listResult(overrides: Partial<ListPrefixResult> = {}): ListPrefixResult {
  return {
    bucket: "example-backups",
    prefix: "docs/",
    rows: [docsRow],
    continuationToken: "next-token",
    isTruncated: false,
    loadedCount: 1,
    statusMessage: "Loaded docs.",
    ...overrides,
  };
}

function nextPageListResult(overrides: Partial<ListPrefixResult> = {}): ListPrefixResult {
  return listResult({
    prefix: "logs/",
    rows: [updatedExistingRow, nextRow],
    loadedCount: 2,
    statusMessage: "Loaded next page.",
    ...overrides,
  });
}

function cancelState(kind: PageListCancelState["kind"]): PageListCancelState {
  return {
    canceled: true,
    kind,
    requestId: `${kind}-request`,
  };
}
