import { describe, expect, it } from "vitest";
import { INITIAL_NATIVE_MENU_STATE, parseNativeMenuState } from "./nativeMenuState.js";

describe("native menu state", () => {
  it("accepts a complete renderer state", () => {
    const state = {
      ...INITIAL_NATIVE_MENU_STATE,
      ready: true,
      activeTab: true,
      selectedRowCount: 2,
    };

    expect(parseNativeMenuState(state)).toEqual(state);
  });

  it("rejects malformed renderer state", () => {
    expect(parseNativeMenuState(undefined)).toBeUndefined();
    expect(parseNativeMenuState({ ...INITIAL_NATIVE_MENU_STATE, ready: "yes" })).toBeUndefined();
    expect(
      parseNativeMenuState({ ...INITIAL_NATIVE_MENU_STATE, selectedRowCount: -1 }),
    ).toBeUndefined();
    expect(
      parseNativeMenuState({ ...INITIAL_NATIVE_MENU_STATE, loadedRowCount: 1.5 }),
    ).toBeUndefined();
  });
});
