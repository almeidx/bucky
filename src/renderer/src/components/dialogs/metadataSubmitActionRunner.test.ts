import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState, ConnectionId } from "../../../../shared/types.js";
import {
  activeTab,
  connectionId,
  metadataDialog,
  source,
} from "./objectDetailSubmitStateTestHelpers.js";
import {
  closeCompletedMetadataSubmitDialog,
  closeStaleMetadataSubmitDialog,
} from "./metadataSubmitLifecycleState.js";
import {
  createMetadataHarness,
  type StartMetadataRewrite,
} from "./metadataSubmitActionRunnerTestHelpers.js";

const staleStatus =
  "Metadata rewrite selection changed. Select the object again to rewrite metadata.";

describe("metadataSubmitActionRunner", () => {
  it("ignores non-metadata dialogs", async () => {
    const harness = createMetadataHarness({ dialog: { kind: "none" } });

    await harness.actions.confirmMetadata();

    expect(harness.api.startMetadataRewrite).not.toHaveBeenCalled();
    expect(harness.setDialog).not.toHaveBeenCalled();
    expect(harness.setObjectPage).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
  });

  it("closes stale metadata dialogs before starting rewrites", async () => {
    const harness = createMetadataHarness({
      latestActiveTab: () => activeTab({ prefix: "archive/" }),
    });

    await harness.actions.confirmMetadata();

    expect(harness.api.startMetadataRewrite).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe(staleStatus);
  });

  it("blocks metadata rewrite submissions with validation warnings or no changes", async () => {
    const unchanged = createMetadataHarness({
      dialog: metadataDialog({
        contentType: "application/json",
        original: { contentType: "application/json", userMetadata: {} },
      }),
    });
    const duplicate = createMetadataHarness({
      dialog: metadataDialog({
        contentType: "application/problem+json",
        userMetadata: "Owner=ops\nowner=dev",
      }),
    });

    await unchanged.actions.confirmMetadata();
    await duplicate.actions.confirmMetadata();

    expect(unchanged.api.startMetadataRewrite).not.toHaveBeenCalled();
    expect(duplicate.api.startMetadataRewrite).not.toHaveBeenCalled();
    expect(unchanged.dialog).toBe(unchanged.initialDialog);
    expect(duplicate.dialog).toBe(duplicate.initialDialog);
    expect(unchanged.setObjectPage).not.toHaveBeenCalled();
    expect(duplicate.setObjectPage).not.toHaveBeenCalled();
  });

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
    expect(harness.page.status).toBe(staleStatus);
  });

  it("leaves other metadata dialogs untouched when closing stale or completed submissions", () => {
    const dialog = metadataDialog({ contentType: "application/problem+json" });
    const other = metadataDialog({ key: "docs/other.json" });

    expect(closeStaleMetadataSubmitDialog(other, dialog)).toBe(other);
    expect(closeCompletedMetadataSubmitDialog(other, dialog)).toBe(other);
  });
});
