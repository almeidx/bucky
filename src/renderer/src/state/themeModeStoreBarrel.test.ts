import { describe, expect, it } from "vitest";
import * as selectors from "./themeModeSelectors.js";
import * as actions from "./themeModeStoreActions.js";
import * as barrel from "./themeModeStore.js";
import * as core from "./themeModeStoreCore.js";

describe("themeModeStore barrel", () => {
  it("keeps core store exports wired to the split module", () => {
    expect(barrel.themeModeFromValue).toBe(core.themeModeFromValue);
    expect(barrel.themeModeLabel).toBe(core.themeModeLabel);
    expect(barrel.themeModeStore).toBe(core.themeModeStore);
  });

  it("keeps action exports wired to the split module", () => {
    expect(barrel.cycleThemeMode).toBe(actions.cycleThemeMode);
  });

  it("keeps selector hook exports wired to the split module", () => {
    expect(barrel.applyInitialThemeMode).toBe(selectors.applyInitialThemeMode);
    expect(barrel.useThemeMode).toBe(selectors.useThemeMode);
    expect(barrel.useThemeModeSync).toBe(selectors.useThemeModeSync);
  });
});
