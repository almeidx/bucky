/* @vitest-environment happy-dom */
import { describe, expect, it } from "vitest";
import { createInputFocusActions } from "./appKeyboardShortcutFocusActions.js";

describe("app keyboard shortcut focus actions", () => {
  it("focuses and selects path and filter inputs when present", () => {
    const pathInput = inputWithValue("s3://example-backups/docs/");
    const filterInput = inputWithValue("readme");
    const { focusFilterInput, focusPathInput } = createInputFocusActions({
      filterInputRef: { current: filterInput },
      pathInputRef: { current: pathInput },
    });

    document.body.append(pathInput, filterInput);
    focusPathInput();
    expect(document.activeElement).toBe(pathInput);
    expect(selectedText(pathInput)).toBe("s3://example-backups/docs/");

    focusFilterInput();
    expect(document.activeElement).toBe(filterInput);
    expect(selectedText(filterInput)).toBe("readme");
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

function inputWithValue(value: string): HTMLInputElement {
  const input = document.createElement("input");
  input.value = value;
  return input;
}

function selectedText(input: HTMLInputElement): string {
  return input.value.slice(input.selectionStart ?? 0, input.selectionEnd ?? 0);
}
