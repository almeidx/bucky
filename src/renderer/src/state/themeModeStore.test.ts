/* @vitest-environment happy-dom */
import { afterEach, describe, expect, it } from "vitest";
import {
  cycleThemeMode,
  themeModeFromValue,
  themeModeLabel,
  themeModeStore,
} from "./themeModeStore.js";

describe("themeModeStore", () => {
  afterEach(() => {
    themeModeStore.actions.setThemeMode("system");
  });

  it("cycles theme modes through system, light, and dark", () => {
    themeModeStore.actions.setThemeMode("system");

    cycleThemeMode();
    expect(themeModeStore.state).toBe("light");

    cycleThemeMode();
    expect(themeModeStore.state).toBe("dark");

    cycleThemeMode();
    expect(themeModeStore.state).toBe("system");
  });

  it("labels theme modes for toolbar and palette surfaces", () => {
    expect(themeModeLabel("system")).toBe("System");
    expect(themeModeLabel("light")).toBe("Light");
    expect(themeModeLabel("dark")).toBe("Dark");
  });

  it("accepts only supported theme values", () => {
    expect(themeModeFromValue("system")).toBe("system");
    expect(themeModeFromValue("light")).toBe("light");
    expect(themeModeFromValue("dark")).toBe("dark");
    expect(themeModeFromValue("contrast")).toBeUndefined();
    expect(themeModeFromValue(null)).toBeUndefined();
  });
});
