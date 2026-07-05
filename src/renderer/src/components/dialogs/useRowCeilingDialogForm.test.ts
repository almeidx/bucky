import { describe, expect, it } from "vitest";
import type { RowCeilingDialogState } from "../../state/dialogState.js";
import {
  isValidRowCeilingDialogFormValues,
  rowCeilingDialogFormValues,
  rowCeilingDialogWithFormValues,
} from "./useRowCeilingDialogForm.js";

describe("useRowCeilingDialogForm helpers", () => {
  it("projects row-ceiling dialog fields into form defaults", () => {
    expect(rowCeilingDialogFormValues(rowCeilingDialog({ nextCeiling: 20_000 }))).toEqual({
      nextCeiling: 20_000,
    });
  });

  it("projects form values back into a row-ceiling dialog shape", () => {
    expect(
      rowCeilingDialogWithFormValues(rowCeilingDialog(), {
        nextCeiling: 25_000,
      }),
    ).toMatchObject({ nextCeiling: 25_000 });
  });

  it("validates form values against the active row-ceiling bounds", () => {
    const dialog = rowCeilingDialog({
      ceiling: 10_000,
      loadedCount: 10_000,
    });

    expect(isValidRowCeilingDialogFormValues(dialog, { nextCeiling: 20_000 })).toBe(true);
    expect(isValidRowCeilingDialogFormValues(dialog, { nextCeiling: 10_000 })).toBe(false);
    expect(isValidRowCeilingDialogFormValues(dialog, { nextCeiling: 9_999 })).toBe(false);
    expect(isValidRowCeilingDialogFormValues(dialog, { nextCeiling: Number.NaN })).toBe(false);
  });
});

function rowCeilingDialog(overrides: Partial<RowCeilingDialogState> = {}): RowCeilingDialogState {
  return {
    kind: "row-ceiling",
    ceiling: 10_000,
    loadedCount: 10_000,
    nextCeiling: 20_000,
    ...overrides,
  };
}
