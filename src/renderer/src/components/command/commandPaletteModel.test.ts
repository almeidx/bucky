import { describe, expect, it } from "vitest";
import type { PaletteAction } from "../../commands/paletteActions.js";
import {
  COMMAND_PALETTE_RESULTS_ID,
  buildCommandPaletteModel,
  commandPaletteBoundaryIndex,
  commandPaletteResultId,
  nextCommandPaletteActiveIndex,
} from "./commandPaletteModel.js";

const actions: PaletteAction[] = [
  { label: "Refresh", value: "refresh" },
  { label: "New Connection", value: "new-connection" },
  { label: "Open Diagnostics", value: "diagnostics" },
];

describe("commandPaletteModel", () => {
  it("projects active result ids and item state", () => {
    expect(buildCommandPaletteModel(actions, 1)).toEqual({
      activeAction: actions[1],
      activeActionId: "command-palette-result-1",
      clampedActiveIndex: 1,
      items: [
        { action: actions[0], active: false, id: "command-palette-result-0" },
        { action: actions[1], active: true, id: "command-palette-result-1" },
        { action: actions[2], active: false, id: "command-palette-result-2" },
      ],
      resultsId: COMMAND_PALETTE_RESULTS_ID,
    });
  });

  it("clamps stale active indexes after actions shrink", () => {
    const model = buildCommandPaletteModel(actions.slice(0, 2), 8);

    expect(model.clampedActiveIndex).toBe(1);
    expect(model.activeAction).toBe(actions[1]);
    expect(model.activeActionId).toBe("command-palette-result-1");
    expect(model.items.map((item) => item.active)).toEqual([false, true]);
  });

  it("builds empty result models without active descendants", () => {
    expect(buildCommandPaletteModel([], 3)).toEqual({
      activeAction: undefined,
      activeActionId: undefined,
      clampedActiveIndex: 0,
      items: [],
      resultsId: COMMAND_PALETTE_RESULTS_ID,
    });
  });

  it("wraps active index movement and preserves empty lists", () => {
    expect(nextCommandPaletteActiveIndex(3, 0, 1)).toBe(1);
    expect(nextCommandPaletteActiveIndex(3, 2, 1)).toBe(0);
    expect(nextCommandPaletteActiveIndex(3, 0, -1)).toBe(2);
    expect(nextCommandPaletteActiveIndex(0, 4, 1)).toBe(4);
  });

  it("builds boundary indexes and stable result ids", () => {
    expect(commandPaletteBoundaryIndex(3, "start")).toBe(0);
    expect(commandPaletteBoundaryIndex(3, "end")).toBe(2);
    expect(commandPaletteBoundaryIndex(0, "end")).toBe(0);
    expect(commandPaletteResultId(12)).toBe("command-palette-result-12");
  });
});
