import { expect } from "vitest";

export function expectRefreshButtonState(
  button: HTMLElement,
  state: { busy: boolean; disabled: boolean },
): void {
  expect(button).toHaveAttribute("aria-busy", String(state.busy));
  expect(button).toHaveAttribute("aria-disabled", String(state.disabled));
  expect(button.querySelector('[data-slot="spinner"]') !== null).toBe(state.busy);
}
