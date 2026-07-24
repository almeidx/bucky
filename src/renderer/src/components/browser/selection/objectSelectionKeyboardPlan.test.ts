import { describe, expect, it } from "vitest";
import { objectSelectionKeyboardPlan } from "./objectSelectionKeyboardPlan.js";
import { keyboardPlanOptions } from "./objectSelectionKeyboardPlanTestHelpers.js";

describe("objectSelectionKeyboardPlan", () => {
  it("ignores handled keys while the preview overlay is open", () => {
    for (const key of [
      "Escape",
      "ContextMenu",
      "ArrowDown",
      "Home",
      "End",
      "PageUp",
      "PageDown",
      "Enter",
    ]) {
      expect(
        objectSelectionKeyboardPlan(
          keyboardPlanOptions({
            key,
            previewOverlayOpen: true,
          }),
        ),
      ).toEqual({ kind: "noop", preventDefault: false, stopPropagation: false });
    }
  });

  it("plans Escape selection cleanup without requiring an active tab", () => {
    expect(
      objectSelectionKeyboardPlan(
        keyboardPlanOptions({
          activeTab: undefined,
          key: "Escape",
        }),
      ),
    ).toEqual({ kind: "clear-selection", preventDefault: true, stopPropagation: true });
  });

  it("returns noop for keys outside the dispatcher", () => {
    expect(objectSelectionKeyboardPlan(keyboardPlanOptions({ key: "F10" }))).toEqual({
      kind: "noop",
      preventDefault: false,
      stopPropagation: false,
    });
  });
});
