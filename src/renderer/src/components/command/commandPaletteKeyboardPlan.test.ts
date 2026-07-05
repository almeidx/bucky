import { describe, expect, it } from "vitest";
import { commandPaletteKeyboardPlan } from "./commandPaletteKeyboardPlan.js";

describe("commandPaletteKeyboardPlan", () => {
  it("plans Escape as a close action", () => {
    expect(plan({ key: "Escape" })).toEqual({ kind: "close", preventDefault: true });
  });

  it("plans wrapped arrow navigation", () => {
    expect(plan({ activeIndex: 2, key: "ArrowDown" })).toEqual({
      activeIndex: 0,
      kind: "set-active-index",
      preventDefault: true,
    });
    expect(plan({ activeIndex: 0, key: "ArrowUp" })).toEqual({
      activeIndex: 2,
      kind: "set-active-index",
      preventDefault: true,
    });
  });

  it("prevents default for arrow keys without results", () => {
    expect(plan({ actionCount: 0, key: "ArrowDown" })).toEqual({
      kind: "noop",
      preventDefault: true,
    });
    expect(plan({ actionCount: 0, key: "ArrowUp" })).toEqual({
      kind: "noop",
      preventDefault: true,
    });
  });

  it("plans Home and End only when results exist", () => {
    expect(plan({ key: "Home" })).toEqual({
      activeIndex: 0,
      kind: "set-active-index",
      preventDefault: true,
    });
    expect(plan({ key: "End" })).toEqual({
      activeIndex: 2,
      kind: "set-active-index",
      preventDefault: true,
    });
    expect(plan({ actionCount: 0, key: "Home" })).toEqual({
      kind: "noop",
      preventDefault: false,
    });
  });

  it("plans active command execution for Enter", () => {
    expect(plan({ activeActionValue: "refresh", key: "Enter" })).toEqual({
      kind: "run-active",
      preventDefault: true,
      value: "refresh",
    });
    expect(plan({ activeActionValue: undefined, key: "Enter" })).toEqual({
      kind: "noop",
      preventDefault: false,
    });
  });

  it("ignores unrelated keys", () => {
    expect(plan({ key: "a" })).toEqual({ kind: "noop", preventDefault: false });
  });
});

function plan(
  overrides: Partial<Parameters<typeof commandPaletteKeyboardPlan>[0]>,
): ReturnType<typeof commandPaletteKeyboardPlan> {
  return commandPaletteKeyboardPlan({
    actionCount: 3,
    activeIndex: 1,
    key: "ArrowDown",
    ...overrides,
  });
}
