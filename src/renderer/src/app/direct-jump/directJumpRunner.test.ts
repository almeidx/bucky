import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState } from "../../../../shared/types.js";
import { bucketSwitchResult, connectionId, tab, tabId } from "./directJumpRunnerTestFixtures.js";
import { createHarness } from "./directJumpRunnerTestHarness.js";
import type { DirectJump } from "./directJumpRunnerTestTypes.js";
import { STALE_DIRECT_JUMP_STATUS } from "./directJumpState.js";

describe("directJumpRunner", () => {
  describe("staleness guards", () => {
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

    it("suppresses region adoption and bucket errors when rejected direct jumps are already stale", async () => {
      const normalizedError = {
        category: "wrong-region",
        title: "Wrong region",
        message: "Use eu-west-1 for this bucket.",
        hint: "Remember the detected region.",
        retryable: true,
        bucket: "logs",
        currentRegion: "us-east-1",
        correctRegion: "eu-west-1",
      } as const;
      const harness = createHarness({
        api: {
          directJump: vi.fn<DirectJump>(async () => {
            throw normalizedError;
          }),
        },
        isCurrentDirectJumpRequest: vi
          .fn<(requestId: number) => boolean>()
          .mockReturnValueOnce(false),
      });

      await harness.run();

      expect(harness.promptForRegionAdoption).not.toHaveBeenCalled();
      expect(harness.updateVisibleBucketStatus).not.toHaveBeenCalled();
      expect(harness.api.updateTab).not.toHaveBeenCalled();
      expect(harness.page.status).toBe("Resolving path.");
    });
  });

  describe("row results", () => {
    it("clears the navigation anchor when the selected direct-jump key has no returned row", async () => {
      const harness = createHarness({
        api: {
          directJump: vi.fn<DirectJump>(async () => ({
            ...bucketSwitchResult(),
            selectedKey: "missing.json",
          })),
        },
      });

      await harness.run();

      expect(harness.setFocusedRowId).toHaveBeenCalledWith(undefined);
      expect(harness.setNavigationRowId).toHaveBeenCalledWith(undefined);
    });

    it("opens the row soft-ceiling dialog when direct jump rows reach the configured ceiling", async () => {
      const harness = createHarness({
        isRowSoftCeilingReached: vi.fn<(loadedCount: number, isTruncated: boolean) => boolean>(
          () => true,
        ),
      });

      await harness.run();

      expect(harness.isRowSoftCeilingReached).toHaveBeenCalledWith(1, false);
      expect(harness.openRowSoftCeilingDialog).toHaveBeenCalledWith(1);
      expect(harness.page.status).toBe("Loaded 1 rows; row soft ceiling reached.");
    });
  });
});
