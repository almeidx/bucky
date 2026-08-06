import { describe, expect, it, vi } from "vitest";
import {
  createHarness,
  rendererSnapshot,
  rowCeilingDialog,
  type SetRowSoftCeiling,
} from "./rowSoftCeilingActionRunnerTestHelpers.js";

describe("rowSoftCeilingActionRunner confirmation", () => {
  it("ignores non-row-ceiling and invalid confirmations", async () => {
    const noDialog = createHarness({ dialog: { kind: "none" } });
    const invalidDialog = createHarness({
      dialog: rowCeilingDialog({ nextCeiling: 10_000 }),
    });

    await noDialog.actions.confirmRowSoftCeiling();
    await invalidDialog.actions.confirmRowSoftCeiling();

    expect(noDialog.api.setRowSoftCeiling).not.toHaveBeenCalled();
    expect(invalidDialog.api.setRowSoftCeiling).not.toHaveBeenCalled();
    expect(noDialog.dialog).toEqual({ kind: "none" });
    expect(invalidDialog.dialog).toEqual(rowCeilingDialog({ nextCeiling: 10_000 }));
  });

  it("floors valid confirmations, applies snapshots, closes dialogs, and writes success status", async () => {
    const next = rendererSnapshot(20_000);
    const harness = createHarness({
      api: { setRowSoftCeiling: vi.fn<SetRowSoftCeiling>(async () => next) },
      dialog: rowCeilingDialog({ nextCeiling: 20_000.8 }),
    });

    await harness.actions.confirmRowSoftCeiling();

    expect(harness.api.setRowSoftCeiling).toHaveBeenCalledWith(20_000);
    expect(harness.appliedSnapshots).toEqual([next]);
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe("Row soft ceiling raised to 20,000 rows.");
  });

  it("keeps active dialogs open and records object-page status when persistence fails", async () => {
    const dialog = rowCeilingDialog({ nextCeiling: 20_000 });
    const harness = createHarness({
      api: {
        setRowSoftCeiling: vi.fn<SetRowSoftCeiling>(async () => {
          throw new Error("Config store unavailable.");
        }),
      },
      dialog,
    });

    await harness.actions.confirmRowSoftCeiling();

    expect(harness.appliedSnapshots).toEqual([]);
    expect(harness.dialog).toEqual({
      ...dialog,
      error: "Row soft ceiling save failed: Config store unavailable.",
    });
    expect(harness.page.status).toBe("Row soft ceiling save failed: Config store unavailable.");
  });
});
