import { describe, expect, it } from "vitest";
import { activeTab, createHarness, renameDialog } from "./objectRenameActionRunnerTestHelpers.js";

describe("objectRenameActionRunner guards", () => {
  it("ignores non-rename dialogs", async () => {
    const harness = createHarness({ dialog: { kind: "none" } });

    await harness.actions.confirmRename();

    expect(harness.latestActiveTab).not.toHaveBeenCalled();
    expect(harness.api.startRename).not.toHaveBeenCalled();
    expect(harness.applyOptimisticSingleObjectRename).not.toHaveBeenCalled();
    expect(harness.setDialog).not.toHaveBeenCalled();
    expect(harness.setObjectPage).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
  });

  it("closes stale rename dialogs before starting rename requests", async () => {
    const dialog = renameDialog();
    const harness = createHarness({
      dialog,
      latestActiveTab: () => activeTab({ prefix: "archive/" }),
    });

    await harness.actions.confirmRename();

    expect(harness.api.startRename).not.toHaveBeenCalled();
    expect(harness.applyOptimisticSingleObjectRename).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe(
      "Rename selection changed. Select the items again to rename or move.",
    );
  });

  it("closes stale rename dialogs when there is no active tab", async () => {
    const dialog = renameDialog();
    const harness = createHarness({
      dialog,
      latestActiveTab: () => undefined,
    });

    await harness.actions.confirmRename();

    expect(harness.api.startRename).not.toHaveBeenCalled();
    expect(harness.applyOptimisticSingleObjectRename).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe(
      "Rename selection changed. Select the items again to rename or move.",
    );
  });

  it("preserves disabled single-object rename dialogs without starting requests", async () => {
    const dialog = renameDialog({ singleObjectName: "report.txt" });
    const harness = createHarness({ dialog });

    await harness.actions.confirmRename();

    expect(harness.api.startRename).not.toHaveBeenCalled();
    expect(harness.applyOptimisticSingleObjectRename).not.toHaveBeenCalled();
    expect(harness.dialog).toBe(dialog);
    expect(harness.page.status).toBe("Ready.");
  });
});
