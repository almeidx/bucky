import { describe, expect, it } from "vitest";
import { STALE_LOAD_ALL_STATUS } from "./loadAllStatusState.js";
import {
  activeTab,
  createHarness,
  loadAllDialog,
  objectPage,
} from "./loadAllActionRunnerTestHelpers.js";

describe("loadAllActionRunner confirm actions", () => {
  it("closes active dialogs and marks completed sort updates after confirming", async () => {
    const sort = { column: "lastModified" as const, direction: "asc" as const };
    const harness = createHarness({
      dialog: loadAllDialog({ sort }),
      page: objectPage({ fullyLoaded: true, isTruncated: false }),
    });

    await harness.actions.confirmLoadAll();

    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.updateViewState).toHaveBeenCalledWith(
      { sort: { ...sort, complete: true } },
      "Sort update failed",
    );
    expect(harness.page.status).toBe("Ready.");
  });

  it("records stale load-all confirmations before running page requests", async () => {
    const harness = createHarness({
      dialog: loadAllDialog(),
      latestActiveTab: () => activeTab({ prefix: "archive/" }),
      page: objectPage({ continuationToken: "next", isTruncated: true }),
    });

    await harness.actions.confirmLoadAll();

    expect(harness.api.listPrefix).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe(STALE_LOAD_ALL_STATUS);
  });

  it("does not mark sort complete when load-all stops before finishing", async () => {
    const sort = { column: "lastModified" as const, direction: "asc" as const };
    const harness = createHarness({
      dialog: loadAllDialog({ sort }),
      isRowSoftCeilingReached: () => true,
      page: objectPage({ continuationToken: "next", fullyLoaded: false, isTruncated: true }),
    });

    await harness.actions.confirmLoadAll();

    expect(harness.updateViewState).not.toHaveBeenCalled();
    expect(harness.page.status).toBe("Loaded 1 rows; row soft ceiling reached.");
  });

  it("skips sort completion when the source goes stale after loading finishes", async () => {
    const sort = { column: "lastModified" as const, direction: "asc" as const };
    let latestCallCount = 0;
    const harness = createHarness({
      dialog: loadAllDialog({ sort }),
      latestActiveTab: () => {
        latestCallCount += 1;
        return latestCallCount <= 2 ? activeTab() : activeTab({ prefix: "archive/" });
      },
      page: objectPage({
        continuationToken: "next",
        fullyLoaded: false,
        isTruncated: true,
      }),
    });

    await harness.actions.confirmLoadAll();

    expect(harness.updateViewState).not.toHaveBeenCalled();
    expect(harness.page.status).toBe(STALE_LOAD_ALL_STATUS);
  });
});
