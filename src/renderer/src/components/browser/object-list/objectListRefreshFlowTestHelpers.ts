import { expect } from "vitest";

export function expectRefreshButtonState(
  button: HTMLElement,
  state: { disabled: boolean; spinning: boolean },
): void {
  expect(button).toHaveAttribute("aria-disabled", String(state.disabled));
  expect(button.querySelector("svg")?.classList.contains("motion-safe:animate-spin")).toBe(
    state.spinning,
  );
}
