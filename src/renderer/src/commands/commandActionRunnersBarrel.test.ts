import { describe, expect, it } from "vitest";
import { runNativeMenuCommand, runPaletteCommandAction } from "./commandActionRunners.js";
import { runNativeMenuCommand as runNativeMenuCommandSource } from "./nativeMenuCommandRunner.js";
import { runPaletteCommandAction as runPaletteCommandActionSource } from "./paletteCommandRunner.js";

describe("command action runner compatibility barrel", () => {
  it("re-exports native menu and palette command runners", () => {
    expect(runNativeMenuCommand).toBe(runNativeMenuCommandSource);
    expect(runPaletteCommandAction).toBe(runPaletteCommandActionSource);
  });
});
