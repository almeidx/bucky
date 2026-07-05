import { describe, expect, it } from "vitest";
import { activeTab, metadataDialog } from "./objectDetailSubmitStateTestHelpers.js";
import { createMetadataHarness } from "./metadataSubmitActionRunnerTestHelpers.js";

describe("metadataSubmitActionRunner guards", () => {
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
    expect(harness.page.status).toBe(
      "Metadata rewrite selection changed. Select the object again to rewrite metadata.",
    );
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
});
