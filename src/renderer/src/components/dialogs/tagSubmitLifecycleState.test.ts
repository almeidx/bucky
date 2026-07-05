import { describe, expect, it } from "vitest";
import {
  closeCompletedTagSubmitDialog,
  closeStaleTagSubmitDialog,
  isTagSubmitStale,
  TAG_SUBMIT_STALE_STATUS,
  tagSubmitFailureStatus,
} from "./tagSubmitLifecycleState.js";
import { activeTab, source, tagDialog } from "./objectDetailSubmitStateTestHelpers.js";

describe("tagSubmitLifecycleState", () => {
  it("detects stale tag submissions from the active tab source", () => {
    expect(isTagSubmitStale(source, activeTab())).toBe(false);
    expect(isTagSubmitStale(source, activeTab({ bucket: "archive-bucket" }))).toBe(true);
  });

  it("closes only matching stale and completed tag dialogs", () => {
    const identity = { source, key: "docs/report.json", tags: "env=stage" };
    const dialog = tagDialog();
    const other = tagDialog({ tags: "env=prod" });

    expect(closeStaleTagSubmitDialog(dialog, identity)).toEqual({ kind: "none" });
    expect(closeStaleTagSubmitDialog(other, identity)).toBe(other);
    expect(closeCompletedTagSubmitDialog(dialog, identity)).toEqual({ kind: "none" });
    expect(closeCompletedTagSubmitDialog(other, identity)).toBe(other);
  });

  it("formats stale and failed tag submit status text", () => {
    expect(TAG_SUBMIT_STALE_STATUS).toBe(
      "Tag edit selection changed. Select the object again to edit tags.",
    );
    expect(tagSubmitFailureStatus(new Error("Tag queue unavailable."))).toBe(
      "Tag edit start failed: Tag queue unavailable.",
    );
  });
});
