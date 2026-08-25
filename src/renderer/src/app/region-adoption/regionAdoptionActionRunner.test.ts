import { describe, expect, it, vi } from "vitest";
import { STALE_REGION_ADOPTION_STATUS } from "./regionAdoptionState.js";
import { type RememberBucketRegion, createHarness } from "./regionAdoptionActionRunnerHarness.js";
import {
  activeTab,
  connection,
  connectionId,
  regionDialog,
  rendererSnapshot,
  retryOptions,
} from "./regionAdoptionActionRunnerTestFixtures.js";

function adoptedSnapshot(tab = activeTab()) {
  return rendererSnapshot([connection({ bucketRegions: { "example-backups": "eu-west-1" } })], tab);
}

function failingRememberBucketRegion() {
  return {
    rememberBucketRegion: vi.fn<RememberBucketRegion>(async () => {
      throw new Error("Config store unavailable.");
    }),
  };
}

describe("regionAdoptionActionRunner", () => {
  it("ignores confirmation when no region mismatch dialog is active", async () => {
    const harness = createHarness({ dialog: { kind: "none" } });

    await harness.actions.confirmRegionAdoption();

    expect(harness.api.rememberBucketRegion).not.toHaveBeenCalled();
    expect(harness.appliedSnapshots).toEqual([]);
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe("Ready.");
  });

  it("remembers the bucket region, closes the dialog, and refreshes the active prefix", async () => {
    const dialog = regionDialog();
    const remembered = adoptedSnapshot();
    const harness = createHarness({
      api: { rememberBucketRegion: vi.fn<RememberBucketRegion>(async () => remembered) },
      dialog,
    });

    await harness.actions.confirmRegionAdoption();

    expect(harness.api.rememberBucketRegion).toHaveBeenCalledWith(
      connectionId,
      "example-backups",
      "eu-west-1",
    );
    expect(harness.appliedSnapshots).toEqual([remembered]);
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.refreshPrefix).toHaveBeenCalledWith(dialog.retryTab, retryOptions());
    expect(harness.jumpPathFromTab).not.toHaveBeenCalled();
  });

  it("retries the original direct path after successful region adoption", async () => {
    const dialog = regionDialog({
      feedbackTarget: "field",
      retryPath: "s3://example-backups/logs/",
    });
    const harness = createHarness({ dialog });

    await harness.actions.confirmRegionAdoption();

    expect(harness.jumpPathFromTab).toHaveBeenCalledWith(
      dialog.retryTab,
      "s3://example-backups/logs/",
      { ...retryOptions(), feedbackTarget: "field" },
    );
    expect(harness.refreshPrefix).not.toHaveBeenCalled();
  });

  describe("guards", () => {
    const staleTab = () => activeTab({ prefix: "archive/" });

    it.each([
      {
        name: "closes stale dialogs after remembered snapshots switch the active source",
        rememberedSnapshot: () => adoptedSnapshot(staleTab()),
        latestActiveTab: undefined,
        expectedDialog: "closed" as const,
        expectedStatus: STALE_REGION_ADOPTION_STATUS,
      },
      {
        name: "keeps active dialogs open when saving the remembered region fails",
        rememberedSnapshot: undefined,
        latestActiveTab: undefined,
        expectedDialog: "failure" as const,
        expectedStatus: "Bucket region save failed: Config store unavailable.",
      },
      {
        name: "closes stale dialogs instead of writing save failures",
        rememberedSnapshot: undefined,
        latestActiveTab: staleTab,
        expectedDialog: "closed" as const,
        expectedStatus: STALE_REGION_ADOPTION_STATUS,
      },
    ])("$name", async ({ rememberedSnapshot, latestActiveTab, expectedDialog, expectedStatus }) => {
      const remembered = rememberedSnapshot?.();
      const dialog = regionDialog();
      const harness = createHarness({
        api: remembered
          ? { rememberBucketRegion: vi.fn<RememberBucketRegion>(async () => remembered) }
          : failingRememberBucketRegion(),
        dialog,
        latestActiveTab,
      });

      await harness.actions.confirmRegionAdoption();

      expect(harness.appliedSnapshots).toEqual(remembered ? [remembered] : []);
      expect(harness.dialog).toEqual(
        expectedDialog === "closed"
          ? { kind: "none" }
          : { ...dialog, error: "Config store unavailable." },
      );
      expect(harness.page.status).toBe(expectedStatus);
      expect(harness.refreshPrefix).not.toHaveBeenCalled();
      expect(harness.jumpPathFromTab).not.toHaveBeenCalled();
    });
  });
});
