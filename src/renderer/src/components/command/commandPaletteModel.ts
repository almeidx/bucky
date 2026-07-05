import type { PaletteAction } from "../../commands/paletteActions.js";

export const COMMAND_PALETTE_RESULTS_ID = "command-palette-results";

export interface CommandPaletteModel {
  activeAction?: PaletteAction;
  activeActionId?: string;
  clampedActiveIndex: number;
  items: CommandPaletteItem[];
  resultsId: string;
}

export interface CommandPaletteItem {
  action: PaletteAction;
  active: boolean;
  id: string;
}

export function buildCommandPaletteModel(
  actions: readonly PaletteAction[],
  activeIndex: number,
): CommandPaletteModel {
  const clampedActiveIndex = actions.length > 0 ? Math.min(activeIndex, actions.length - 1) : 0;
  const activeAction = actions[clampedActiveIndex];
  const activeActionId = activeAction ? commandPaletteResultId(clampedActiveIndex) : undefined;

  return {
    activeAction,
    activeActionId,
    clampedActiveIndex,
    items: actions.map((action, index) => ({
      action,
      active: index === clampedActiveIndex,
      id: commandPaletteResultId(index),
    })),
    resultsId: COMMAND_PALETTE_RESULTS_ID,
  };
}

export function nextCommandPaletteActiveIndex(
  actionCount: number,
  currentIndex: number,
  direction: 1 | -1,
): number {
  return actionCount > 0 ? (currentIndex + direction + actionCount) % actionCount : currentIndex;
}

export function commandPaletteBoundaryIndex(
  actionCount: number,
  boundary: "end" | "start",
): number {
  return boundary === "end" && actionCount > 0 ? actionCount - 1 : 0;
}

export function commandPaletteResultId(index: number): string {
  return `command-palette-result-${index.toString()}`;
}
