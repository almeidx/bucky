import { describe, expect, it, vi } from "vitest";
import { STALE_LOAD_ALL_STATUS } from "./loadAllStatusState.js";
import { type CancelListPrefixRequest, createHarness } from "./loadAllActionRunnerHarness.js";
import {
  activeTab,
  loadAllDialog,
  objectPage,
  objectRow,
  source,
} from "./loadAllActionRunnerTestFixtures.js";

const sort = { column: "lastModified" as const, direction: "asc" as const };

describe("loadAllActionRunner request actions", () => {
  it("opens load-all dialogs for active truncated pages", () => {
    const sizeSort = { column: "size" as const, direction: "desc" as const };
    const harness = createHarness({
      activeTab: activeTab({ filterText: "error" }),
      page: objectPage({ isTruncated: true, rows: [objectRow("logs/a.txt")] }),
    });

    harness.actions.requestLoadAll("sort", sizeSort);

    expect(harness.dialog).toEqual({
      kind: "load-all",
      source,
      reason: "sort",
      estimate: {
        estimatedObjects: 1001,
        estimatedListRequests: 2,
        estimatedMemoryBytes: 320320,
        message: "About 1,001 objects, 2 LIST requests, and 312.8 KiB RAM may be needed.",
      },
      filterText: "error",
      loadedCount: 1,
      sort: sizeSort,
    });
  });

  it("does not open load-all dialogs without an active truncated target", () => {
    const missingTarget = createHarness({ activeTab: undefined });
    missingTarget.actions.requestLoadAll();

    expect(missingTarget.dialog).toEqual({ kind: "none" });

    const completePage = createHarness({
      page: objectPage({ isTruncated: false, rows: [objectRow("logs/a.txt")] }),
    });
    completePage.actions.requestLoadAll();

    expect(completePage.dialog).toEqual({ kind: "none" });
  });
});

describe("loadAllActionRunner confirm actions", () => {
  it.each([
    {
      name: "closes active dialogs and marks completed sort updates after confirming",
      options: {
        dialog: loadAllDialog({ sort }),
        page: objectPage({ fullyLoaded: true, isTruncated: false }),
      },
      listPrefixCalls: 0,
      viewStateCalls: [[{ sort: { ...sort, complete: true } }, "Sort update failed"]],
      expectedStatus: "Ready.",
    },
    {
      name: "records stale load-all confirmations before running page requests",
      options: {
        dialog: loadAllDialog(),
        latestActiveTab: () => activeTab({ prefix: "archive/" }),
        page: objectPage({ continuationToken: "next", isTruncated: true }),
      },
      listPrefixCalls: 0,
      viewStateCalls: [],
      expectedStatus: STALE_LOAD_ALL_STATUS,
    },
    {
      name: "does not mark sort complete when load-all stops before finishing",
      options: {
        dialog: loadAllDialog({ sort }),
        isRowSoftCeilingReached: () => true,
        page: objectPage({ continuationToken: "next", fullyLoaded: false, isTruncated: true }),
      },
      listPrefixCalls: 0,
      viewStateCalls: [],
      expectedStatus: "Loaded 1 rows; row soft ceiling reached.",
    },
    {
      name: "skips sort completion when the source goes stale after loading finishes",
      options: {
        dialog: loadAllDialog({ sort }),
        latestActiveTab: staleAfterTwoLookups(),
        page: objectPage({ continuationToken: "next", fullyLoaded: false, isTruncated: true }),
      },
      listPrefixCalls: 1,
      viewStateCalls: [],
      expectedStatus: STALE_LOAD_ALL_STATUS,
    },
  ])("$name", async ({ options, listPrefixCalls, viewStateCalls, expectedStatus }) => {
    const harness = createHarness(options);

    await harness.actions.confirmLoadAll();

    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.api.listPrefix).toHaveBeenCalledTimes(listPrefixCalls);
    expect(harness.updateViewState.mock.calls).toEqual(viewStateCalls);
    expect(harness.page.status).toBe(expectedStatus);
  });
});

describe("loadAllActionRunner cancellation actions", () => {
  it.each([
    {
      name: "cancels active load-all requests and forwards cancel IPC failures to page status",
      options: {
        api: {
          cancelListPrefixRequest: vi.fn<CancelListPrefixRequest>(async () => {
            throw new Error("Cancel IPC unavailable.");
          }),
        },
        cancelState: { canceled: false, requestId: "load-all-page-1", rowsLoaded: 10 },
      },
      cancelIpcCalls: [["load-all-page-1"]],
      expectedStatus: "Cancel load all failed: Cancel IPC unavailable.",
    },
    {
      name: "does not write canceling state when no load-all request is active",
      options: { cancelState: undefined },
      cancelIpcCalls: [],
      expectedStatus: "Ready.",
    },
    {
      name: "marks canceling state without IPC when active requests have no page request id",
      options: { cancelState: { canceled: false, rowsLoaded: 10 } },
      cancelIpcCalls: [],
      expectedStatus: "Canceling load all.",
    },
  ])("$name", async ({ options, cancelIpcCalls, expectedStatus }) => {
    const harness = createHarness(options);

    harness.actions.cancelLoadAllRows();
    await Promise.resolve();

    expect(harness.loadAllRequests.cancelLoadAllRequest).toHaveBeenCalledOnce();
    expect(vi.mocked(harness.api.cancelListPrefixRequest).mock.calls).toEqual(cancelIpcCalls);
    expect(harness.page.status).toBe(expectedStatus);
  });
});

function staleAfterTwoLookups() {
  let lookups = 0;
  return () => {
    lookups += 1;
    return lookups <= 2 ? activeTab() : activeTab({ prefix: "archive/" });
  };
}
