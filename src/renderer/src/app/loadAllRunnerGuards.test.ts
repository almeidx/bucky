import { describe, expect, it, vi } from "vitest";
import { STALE_LOAD_ALL_STATUS } from "./loadAllStatusState.js";
import { activeTab, objectRow, type ListPrefix } from "./loadAllActionRunnerTestHelpers.js";
import { createLoadAllRunnerHarness } from "./loadAllRunnerTestHarness.js";

describe("loadAllRunner guards", () => {
  it("stops before requesting another page when the row soft ceiling is reached", async () => {
    const harness = createLoadAllRunnerHarness({ isRowSoftCeilingReached: () => true });

    const loaded = await harness.run();

    expect(loaded).toBe(false);
    expect(harness.api.listPrefix).not.toHaveBeenCalled();
    expect(harness.openRowSoftCeilingDialog).toHaveBeenCalledWith(1);
    expect(harness.page).toMatchObject({
      rows: [objectRow("logs/a.txt")],
      continuationToken: "next",
      isTruncated: true,
      loading: false,
      status: "Loaded 1 rows; row soft ceiling reached.",
      fullyLoaded: false,
    });
  });

  it("stops after merging a page when the row soft ceiling is reached", async () => {
    const harness = createLoadAllRunnerHarness({
      isRowSoftCeilingReached: (loadedCount) => loadedCount >= 2,
    });

    const loaded = await harness.run();

    expect(loaded).toBe(false);
    expect(harness.api.listPrefix).toHaveBeenCalledOnce();
    expect(harness.openRowSoftCeilingDialog).toHaveBeenCalledWith(2);
    expect(harness.updateVisibleBucketStatus).toHaveBeenCalledWith("example-backups", "verified");
    expect(harness.page).toMatchObject({
      rows: [objectRow("logs/a.txt"), objectRow("logs/b.txt")],
      continuationToken: undefined,
      isTruncated: false,
      loading: false,
      status: "Loaded 2 rows; row soft ceiling reached.",
      fullyLoaded: true,
    });
  });

  it("records stale status after a continuation response without merging returned rows", async () => {
    let currentActiveTab = activeTab();
    const harness = createLoadAllRunnerHarness({
      latestActiveTab: () => currentActiveTab,
      api: {
        listPrefix: vi.fn<ListPrefix>(async () => {
          currentActiveTab = activeTab({ prefix: "archive/" });
          return {
            bucket: "example-backups",
            prefix: "logs/",
            rows: [objectRow("logs/b.txt")],
            continuationToken: undefined,
            isTruncated: false,
            loadedCount: 2,
            statusMessage: "Loaded 2 objects.",
          };
        }),
      },
    });

    const loaded = await harness.run();

    expect(loaded).toBe(false);
    expect(harness.updateVisibleBucketStatus).not.toHaveBeenCalled();
    expect(harness.page).toMatchObject({
      rows: [objectRow("logs/a.txt")],
      continuationToken: "next",
      isTruncated: true,
      loading: false,
      status: STALE_LOAD_ALL_STATUS,
    });
  });
});
