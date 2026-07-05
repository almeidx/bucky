import { describe, expect, it } from "vitest";
import * as actions from "./commandPaletteStoreActions.js";
import * as selectors from "./commandPaletteSelectors.js";
import * as core from "./commandPaletteStoreCore.js";
import * as barrel from "./commandPaletteStore.js";

describe("commandPaletteStore barrel", () => {
  it("keeps core store exports wired to the split module", () => {
    expect(barrel.INITIAL_COMMAND_PALETTE_STATE).toBe(core.INITIAL_COMMAND_PALETTE_STATE);
    expect(barrel.commandPaletteStore).toBe(core.commandPaletteStore);
  });

  it("keeps action exports wired to the split module", () => {
    expect(barrel.closeCommandPalette).toBe(actions.closeCommandPalette);
    expect(barrel.completeCommandPaletteAction).toBe(actions.completeCommandPaletteAction);
    expect(barrel.openCommandPalette).toBe(actions.openCommandPalette);
    expect(barrel.resetCommandPalette).toBe(actions.resetCommandPalette);
    expect(barrel.setCommandPaletteQuery).toBe(actions.setCommandPaletteQuery);
  });

  it("keeps selector hook exports wired to the split module", () => {
    expect(barrel.useCommandPaletteOpen).toBe(selectors.useCommandPaletteOpen);
    expect(barrel.useCommandPaletteQuery).toBe(selectors.useCommandPaletteQuery);
    expect(barrel.useCommandPaletteQuerySeeded).toBe(selectors.useCommandPaletteQuerySeeded);
    expect(barrel.useCommandPaletteState).toBe(selectors.useCommandPaletteState);
  });
});
