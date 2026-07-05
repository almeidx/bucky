import { describe, expect, it } from "vitest";
import {
  closeCompletedMetadataSubmitDialog,
  closeStaleMetadataSubmitDialog,
  isMetadataSubmitStale,
  METADATA_SUBMIT_STALE_STATUS,
  metadataSubmitFailureStatus,
} from "./metadataSubmitLifecycleState.js";
import { activeTab, metadataDialog } from "./objectDetailSubmitStateTestHelpers.js";

describe("metadataSubmitLifecycleState", () => {
  it("detects stale metadata submissions from the active tab source", () => {
    const dialog = metadataDialog();

    expect(isMetadataSubmitStale(dialog, activeTab())).toBe(false);
    expect(isMetadataSubmitStale(dialog, activeTab({ prefix: "archive/" }))).toBe(true);
  });

  it("closes only matching stale and completed metadata dialogs", () => {
    const dialog = metadataDialog({ contentType: "application/problem+json" });
    const other = metadataDialog({ key: "docs/other.json" });

    expect(closeStaleMetadataSubmitDialog(dialog, dialog)).toEqual({ kind: "none" });
    expect(closeStaleMetadataSubmitDialog(other, dialog)).toBe(other);
    expect(closeCompletedMetadataSubmitDialog(dialog, dialog)).toEqual({ kind: "none" });
    expect(closeCompletedMetadataSubmitDialog(other, dialog)).toBe(other);
  });

  it("formats stale and failed metadata submit status text", () => {
    expect(METADATA_SUBMIT_STALE_STATUS).toBe(
      "Metadata rewrite selection changed. Select the object again to rewrite metadata.",
    );
    expect(metadataSubmitFailureStatus(new Error("Metadata queue unavailable."))).toBe(
      "Metadata rewrite start failed: Metadata queue unavailable.",
    );
  });
});
