import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState, ConnectionId } from "../../../../shared/types.js";
import {
  activeTab,
  connectionId,
  metadataDialog,
  source,
} from "./objectDetailSubmitStateTestHelpers.js";
import {
  createMetadataHarness,
  type StartMetadataRewrite,
} from "./metadataSubmitActionRunnerTestHelpers.js";

describe("metadataSubmitActionRunner submissions", () => {
  it("starts metadata rewrites with normalized values and closes matching dialogs", async () => {
    const dialog = metadataDialog({
      contentType: " application/problem+json ",
      contentDisposition: ' attachment; filename="report.json" ',
      contentEncoding: " gzip ",
      cacheControl: " max-age=3600 ",
      userMetadata: "x-amz-meta-owner=ops\nteam=platform",
    });
    const harness = createMetadataHarness({ dialog });

    await harness.actions.confirmMetadata();

    expect(harness.api.startMetadataRewrite).toHaveBeenCalledOnce();
    expect(harness.api.startMetadataRewrite).toHaveBeenCalledWith({
      connectionId,
      bucket: source.bucket,
      key: "docs/report.json",
      storageClass: "Standard",
      contentType: "application/problem+json",
      contentDisposition: 'attachment; filename="report.json"',
      contentEncoding: "gzip",
      cacheControl: "max-age=3600",
      userMetadata: { owner: "ops", team: "platform" },
    });
    expect(harness.dialog).toEqual({ kind: "none" });
  });

  it("records active metadata rewrite start failures without closing dialogs", async () => {
    const dialog = metadataDialog({ contentType: "application/problem+json" });
    const harness = createMetadataHarness({
      api: {
        startMetadataRewrite: vi.fn<StartMetadataRewrite>(async () => {
          throw new Error("Metadata queue unavailable.");
        }),
      },
      dialog,
    });

    await harness.actions.confirmMetadata();

    expect(harness.api.startMetadataRewrite).toHaveBeenCalledOnce();
    expect(harness.dialog).toEqual({
      ...dialog,
      error: "Metadata rewrite start failed: Metadata queue unavailable.",
    });
    expect(harness.page.status).toBe("Metadata rewrite start failed: Metadata queue unavailable.");
  });

  it("closes stale metadata dialogs instead of surfacing rejected start failures", async () => {
    const latestActiveTab = vi
      .fn<() => BrowseTabState | undefined>()
      .mockReturnValueOnce(activeTab())
      .mockReturnValue(activeTab({ connectionId: "other-connection" as ConnectionId }));
    const harness = createMetadataHarness({
      api: {
        startMetadataRewrite: vi.fn<StartMetadataRewrite>(async () => {
          throw new Error("Metadata queue unavailable.");
        }),
      },
      dialog: metadataDialog({ contentType: "application/problem+json" }),
      latestActiveTab,
    });

    await harness.actions.confirmMetadata();

    expect(harness.api.startMetadataRewrite).toHaveBeenCalledOnce();
    expect(latestActiveTab).toHaveBeenCalledTimes(2);
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe(
      "Metadata rewrite selection changed. Select the object again to rewrite metadata.",
    );
  });
});
