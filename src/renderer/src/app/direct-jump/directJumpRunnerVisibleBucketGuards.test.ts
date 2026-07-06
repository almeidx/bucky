import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState } from "../../../../shared/types.js";
import { STALE_DIRECT_JUMP_STATUS } from "./directJumpState.js";
import { connectionId, createHarness, tab, tabId } from "./directJumpRunnerTestHelpers.js";

describe("directJumpRunner visible bucket guards", () => {
  it("does not update the tab when a bucket-switch result becomes stale after loading the visible bucket", async () => {
    const harness = createHarness({
      isCurrentDirectJumpRequest: vi
        .fn<(requestId: number) => boolean>()
        .mockReturnValueOnce(true)
        .mockReturnValueOnce(false),
    });

    await harness.run();

    expect(harness.loadBucketsWithVisibleBucket).toHaveBeenCalledWith(
      connectionId,
      "logs",
      "unverified",
      {
        source: { tabId, connectionId },
      },
    );
    expect(harness.api.updateTab).not.toHaveBeenCalled();
    expect(harness.page.status).toBe("Resolving path.");
    expect(harness.promptForRegionAdoption).not.toHaveBeenCalled();
  });

  it("writes stale status when the active tab changes after visible bucket loading", async () => {
    const harness = createHarness({
      latestActiveTab: vi
        .fn<() => BrowseTabState | undefined>()
        .mockReturnValueOnce(tab())
        .mockReturnValueOnce(tab({ prefix: "archive/" })),
    });

    await harness.run();

    expect(harness.loadBucketsWithVisibleBucket).toHaveBeenCalledOnce();
    expect(harness.api.updateTab).not.toHaveBeenCalled();
    expect(harness.page.status).toBe(STALE_DIRECT_JUMP_STATUS);
    expect(harness.promptForRegionAdoption).not.toHaveBeenCalled();
  });
});
