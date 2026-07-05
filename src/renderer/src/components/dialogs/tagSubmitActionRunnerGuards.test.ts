import { describe, expect, it } from "vitest";
import { activeTab, tagDialog } from "./objectDetailSubmitStateTestHelpers.js";
import { createTagHarness } from "./tagSubmitActionRunnerTestHelpers.js";

describe("tagSubmitActionRunner guards", () => {
  it("ignores non-tag dialogs", async () => {
    const harness = createTagHarness({ dialog: { kind: "none" } });

    await harness.actions.confirmTags();

    expect(harness.api.startTagEdit).not.toHaveBeenCalled();
    expect(harness.setDialog).not.toHaveBeenCalled();
    expect(harness.setObjectPage).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
  });

  it("closes stale tag dialogs before starting edits", async () => {
    const harness = createTagHarness({
      latestActiveTab: () => activeTab({ prefix: "archive/" }),
    });

    await harness.actions.confirmTags();

    expect(harness.api.startTagEdit).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe(
      "Tag edit selection changed. Select the object again to edit tags.",
    );
  });

  it("blocks invalid tag submissions without closing dialogs", async () => {
    const harness = createTagHarness({ dialog: tagDialog({ tags: "Env=prod\nenv=dev" }) });

    await harness.actions.confirmTags();

    expect(harness.api.startTagEdit).not.toHaveBeenCalled();
    expect(harness.setDialog).not.toHaveBeenCalled();
    expect(harness.dialog).toBe(harness.initialDialog);
    expect(harness.setObjectPage).not.toHaveBeenCalled();
  });
});
