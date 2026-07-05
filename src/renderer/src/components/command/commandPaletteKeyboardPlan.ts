import {
  commandPaletteBoundaryIndex,
  nextCommandPaletteActiveIndex,
} from "./commandPaletteModel.js";

export type CommandPaletteKeyboardPlan =
  | { kind: "noop"; preventDefault: boolean }
  | { kind: "close"; preventDefault: true }
  | { activeIndex: number; kind: "set-active-index"; preventDefault: true }
  | { kind: "run-active"; preventDefault: true; value: string };

export interface CommandPaletteKeyboardPlanOptions {
  actionCount: number;
  activeActionValue?: string;
  activeIndex: number;
  key: string;
}

export function commandPaletteKeyboardPlan({
  actionCount,
  activeActionValue,
  activeIndex,
  key,
}: CommandPaletteKeyboardPlanOptions): CommandPaletteKeyboardPlan {
  if (key === "Escape") {
    return { kind: "close", preventDefault: true };
  }
  if (key === "ArrowDown" || key === "ArrowUp") {
    if (actionCount === 0) {
      return { kind: "noop", preventDefault: true };
    }
    return {
      activeIndex: nextCommandPaletteActiveIndex(
        actionCount,
        activeIndex,
        key === "ArrowDown" ? 1 : -1,
      ),
      kind: "set-active-index",
      preventDefault: true,
    };
  }
  if (key === "Home" || key === "End") {
    return actionCount > 0
      ? {
          activeIndex: commandPaletteBoundaryIndex(actionCount, key === "Home" ? "start" : "end"),
          kind: "set-active-index",
          preventDefault: true,
        }
      : noopPlan();
  }
  if (key === "Enter" && activeActionValue) {
    return { kind: "run-active", preventDefault: true, value: activeActionValue };
  }
  return noopPlan();
}

function noopPlan(): CommandPaletteKeyboardPlan {
  return { kind: "noop", preventDefault: false };
}
