import { describe, expect, it, vi } from "vitest";
import {
  connection,
  connectionId,
  createHarness,
  regionDialog,
  rendererSnapshot,
  retryOptions,
  type RememberBucketRegion,
} from "./regionAdoptionActionRunnerTestHelpers.js";

describe("regionAdoptionActionRunner retry", () => {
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
    const remembered = rendererSnapshot([
      connection({ bucketRegions: { "example-backups": "eu-west-1" } }),
    ]);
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
    const dialog = regionDialog({ retryPath: "s3://example-backups/logs/" });
    const harness = createHarness({ dialog });

    await harness.actions.confirmRegionAdoption();

    expect(harness.jumpPathFromTab).toHaveBeenCalledWith(
      dialog.retryTab,
      "s3://example-backups/logs/",
      retryOptions(),
    );
    expect(harness.refreshPrefix).not.toHaveBeenCalled();
  });
});
