import { describe, expect, it } from "vitest";
import type { DialogState } from "../../state/dialogStore.js";
import {
  isRowSoftCeilingReached,
  rowSoftCeilingConfirmValue,
  rowSoftCeilingDialogState,
  rowSoftCeilingSaveFailureStatus,
  rowSoftCeilingSavedStatus,
} from "./rowSoftCeilingState.js";

describe("rowSoftCeilingState", () => {
  it("detects reached soft ceilings only for truncated pages at the boundary", () => {
    expect(isRowSoftCeilingReached(10, true, 10)).toBe(true);
    expect(isRowSoftCeilingReached(11, true, 10)).toBe(true);
    expect(isRowSoftCeilingReached(9, true, 10)).toBe(false);
    expect(isRowSoftCeilingReached(10, false, 10)).toBe(false);
    expect(isRowSoftCeilingReached(10, true, Number.POSITIVE_INFINITY)).toBe(false);
  });

  it("builds suggested row soft-ceiling dialogs", () => {
    expect(rowSoftCeilingDialogState(2_000, 3_000)).toEqual({
      kind: "row-ceiling",
      loadedCount: 2_000,
      ceiling: 3_000,
      nextCeiling: 6_000,
    });
    expect(rowSoftCeilingDialogState(10_000, 2_000)).toEqual({
      kind: "row-ceiling",
      loadedCount: 10_000,
      ceiling: 2_000,
      nextCeiling: 11_000,
    });
  });

  it("normalizes confirm values only for valid row-ceiling dialogs", () => {
    expect(
      rowSoftCeilingConfirmValue({
        kind: "row-ceiling",
        loadedCount: 10_000,
        ceiling: 10_000,
        nextCeiling: 20_000.8,
      }),
    ).toBe(20_000);
    expect(rowSoftCeilingConfirmValue({ kind: "none" })).toBeUndefined();
    expect(rowSoftCeilingConfirmValue(rowCeilingDialog({ nextCeiling: 9_999 }))).toBeUndefined();
    expect(rowSoftCeilingConfirmValue(rowCeilingDialog({ nextCeiling: 10_000 }))).toBeUndefined();
    expect(
      rowSoftCeilingConfirmValue(rowCeilingDialog({ nextCeiling: Number.NaN })),
    ).toBeUndefined();
  });

  it("builds persistence status copy", () => {
    expect(rowSoftCeilingSaveFailureStatus(new Error("Config store unavailable."))).toBe(
      "Row soft ceiling save failed: Config store unavailable.",
    );
    expect(rowSoftCeilingSavedStatus(20_000)).toBe("Row soft ceiling raised to 20,000 rows.");
  });
});

function rowCeilingDialog(
  overrides: Partial<Extract<DialogState, { kind: "row-ceiling" }>> = {},
): Extract<DialogState, { kind: "row-ceiling" }> {
  return {
    kind: "row-ceiling",
    loadedCount: 10_000,
    ceiling: 10_000,
    nextCeiling: 20_000,
    ...overrides,
  };
}
