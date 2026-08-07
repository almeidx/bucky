/* @vitest-environment happy-dom */
import { describe, expect, it, vi } from "vitest";
import { createInputFocusActions } from "./appKeyboardShortcutFocusActions.js";

describe("app keyboard shortcut focus actions", () => {
  it("focuses and selects path and filter inputs when present", () => {
    const pathInput = inputWithMockedSelect();
    const filterInput = inputWithMockedSelect();
    const { focusFilterInput, focusPathInput } = createInputFocusActions({
      filterInputRef: { current: filterInput },
      pathInputRef: { current: pathInput },
    });

    document.body.append(pathInput, filterInput);
    focusPathInput();
    expect(document.activeElement).toBe(pathInput);
    expect(pathInput.select).toHaveBeenCalledOnce();

    focusFilterInput();
    expect(document.activeElement).toBe(filterInput);
    expect(filterInput.select).toHaveBeenCalledOnce();
  });

  it("ignores missing input refs", () => {
    const actions = createInputFocusActions({
      filterInputRef: { current: null },
      pathInputRef: { current: null },
    });

    expect(() => actions.focusPathInput()).not.toThrow();
    expect(() => actions.focusFilterInput()).not.toThrow();
  });
});

function inputWithMockedSelect(): HTMLInputElement {
  const input = document.createElement("input");
  input.select = vi.fn<() => void>();
  return input;
}
