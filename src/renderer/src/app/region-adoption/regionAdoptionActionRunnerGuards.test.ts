import { describe, expect, it, vi } from "vitest";
import { STALE_REGION_ADOPTION_STATUS } from "./regionAdoptionState.js";
import {
  activeTab,
  connection,
  createHarness,
  regionDialog,
  rendererSnapshot,
  type RememberBucketRegion,
} from "./regionAdoptionActionRunnerTestHelpers.js";

describe("regionAdoptionActionRunner guards", () => {
  it("closes stale dialogs after remembered snapshots switch the active source", async () => {
    const remembered = rendererSnapshot(
      [connection({ bucketRegions: { "example-backups": "eu-west-1" } })],
      activeTab({ prefix: "archive/" }),
    );
    const harness = createHarness({
      api: { rememberBucketRegion: vi.fn<RememberBucketRegion>(async () => remembered) },
      dialog: regionDialog(),
    });

    await harness.actions.confirmRegionAdoption();

    expect(harness.appliedSnapshots).toEqual([remembered]);
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe(STALE_REGION_ADOPTION_STATUS);
    expect(harness.refreshPrefix).not.toHaveBeenCalled();
    expect(harness.jumpPathFromTab).not.toHaveBeenCalled();
  });

  it("keeps active dialogs open when saving the remembered region fails", async () => {
    const dialog = regionDialog();
    const harness = createHarness({
      api: {
        rememberBucketRegion: vi.fn<RememberBucketRegion>(async () => {
          throw new Error("Config store unavailable.");
        }),
      },
      dialog,
    });

    await harness.actions.confirmRegionAdoption();

    expect(harness.appliedSnapshots).toEqual([]);
    expect(harness.dialog).toBe(dialog);
    expect(harness.page.status).toBe("Bucket region save failed: Config store unavailable.");
    expect(harness.refreshPrefix).not.toHaveBeenCalled();
    expect(harness.jumpPathFromTab).not.toHaveBeenCalled();
  });

  it("closes stale dialogs instead of writing save failures", async () => {
    const harness = createHarness({
      api: {
        rememberBucketRegion: vi.fn<RememberBucketRegion>(async () => {
          throw new Error("Config store unavailable.");
        }),
      },
      dialog: regionDialog(),
      latestActiveTab: () => activeTab({ prefix: "archive/" }),
    });

    await harness.actions.confirmRegionAdoption();

    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe(STALE_REGION_ADOPTION_STATUS);
    expect(harness.refreshPrefix).not.toHaveBeenCalled();
    expect(harness.jumpPathFromTab).not.toHaveBeenCalled();
  });
});
