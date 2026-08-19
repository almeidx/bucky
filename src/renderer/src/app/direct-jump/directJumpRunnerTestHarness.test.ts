import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState } from "../../../../shared/types.js";
import {
  bucketSwitchResult,
  connectionId,
  objectPage,
  tab,
} from "./directJumpRunnerTestFixtures.js";
import { createHarness } from "./directJumpRunnerTestHarness.js";
import type { DirectJump, UpdateTab } from "./directJumpRunnerTestTypes.js";

describe("directJumpRunnerTestHarness", () => {
  it("keeps the returned harness shape and default successful run behavior stable", async () => {
    const harness = createHarness();

    expect(Object.keys(harness).sort()).toEqual([
      "api",
      "beginDirectJumpRequest",
      "isCurrentDirectJumpRequest",
      "isRowSoftCeilingReached",
      "latestActiveTab",
      "loadBucketsWithVisibleBucket",
      "openRowSoftCeilingDialog",
      "page",
      "promptForRegionAdoption",
      "run",
      "setOpeningBucket",
      "updateVisibleBucketStatus",
    ]);
    expect(harness.page).toEqual(objectPage());

    await harness.run();

    expect(harness.api.directJump).toHaveBeenCalledWith(
      connectionId,
      "example-backups",
      "s3://logs/",
    );
    expect(harness.beginDirectJumpRequest).toHaveBeenCalledOnce();
    expect(harness.setOpeningBucket).toHaveBeenCalledWith(undefined);
    expect(
      harness.isCurrentDirectJumpRequest.mock.calls.every(([requestId]) => requestId === 1),
    ).toBe(true);
    expect(harness.updateVisibleBucketStatus).toHaveBeenCalledWith("logs", "verified");
    expect(harness.openRowSoftCeilingDialog).not.toHaveBeenCalled();
    expect(harness.page).toEqual({
      rows: [
        {
          id: "object:manifest.json",
          type: "object",
          key: "manifest.json",
          displayName: "manifest.json",
        },
      ],
      continuationToken: undefined,
      isTruncated: false,
      loading: false,
      status: "End of prefix.",
      fullyLoaded: true,
    });
  });

  it("merges partial API overrides with defaults", async () => {
    const directJump = vi.fn<DirectJump>(async () => bucketSwitchResult());
    const directJumpOverride = createHarness({ api: { directJump } });

    await directJumpOverride.run();

    expect(directJump).toHaveBeenCalledOnce();
    expect(directJumpOverride.api.updateTab).toHaveBeenCalledOnce();

    const updateTab = vi.fn<UpdateTab>(async (nextTab) => ({
      schemaVersion: 1,
      activeTabId: nextTab.id,
      tabs: [nextTab],
      layout: {
        inspectorOpen: false,
        transferDrawerOpen: false,
        diagnosticsOpen: false,
      },
      recentReports: [],
    }));
    const updateTabOverride = createHarness({ api: { updateTab } });

    await updateTabOverride.run();

    expect(updateTabOverride.api.directJump).toHaveBeenCalledOnce();
    expect(updateTab).toHaveBeenCalledOnce();
  });

  it("passes custom paths through and wraps function overrides as mocks", async () => {
    const isCurrentDirectJumpRequest = (requestId: number) => requestId === 1;
    const latestActiveTab = (): BrowseTabState | undefined => tab();
    const isRowSoftCeilingReached = (loadedCount: number, isTruncated: boolean) =>
      loadedCount === 1 && !isTruncated;
    const harness = createHarness({
      isCurrentDirectJumpRequest,
      latestActiveTab,
      isRowSoftCeilingReached,
    });

    await harness.run("s3://logs/archive/");

    expect(harness.api.directJump).toHaveBeenCalledWith(
      connectionId,
      "example-backups",
      "s3://logs/archive/",
    );
    expect(harness.isCurrentDirectJumpRequest).toHaveBeenCalled();
    expect(harness.latestActiveTab).toHaveBeenCalled();
    expect(harness.isRowSoftCeilingReached).toHaveBeenCalledWith(1, false);
    expect(harness.openRowSoftCeilingDialog).toHaveBeenCalledWith(1);
  });
});
