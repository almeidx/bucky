import { describe, expect, it } from "vitest";
import { createHarness } from "./rowSoftCeilingActionRunnerTestHelpers.js";

describe("rowSoftCeilingActionRunner opening", () => {
  it("detects and opens row soft-ceiling dialogs through injected defaults", () => {
    const harness = createHarness({ rowSoftCeiling: 5_000 });

    expect(harness.actions.isRowSoftCeilingReached(5_000, true)).toBe(true);
    expect(harness.actions.isRowSoftCeilingReached(4_999, true)).toBe(false);
    expect(harness.actions.isRowSoftCeilingReached(5_000, false)).toBe(false);

    harness.actions.openRowSoftCeilingDialog(5_000);

    expect(harness.dialog).toEqual({
      kind: "row-ceiling",
      loadedCount: 5_000,
      ceiling: 5_000,
      nextCeiling: 10_000,
    });
  });
});
