import { cycleThemeMode, setThemeMode } from "../state/themeModeStore.js";
import { paletteActionThemeMode } from "./paletteActionPresentation.js";
import type { PaletteCommandRunnerContext } from "./paletteCommandRunnerTypes.js";

export async function runPaletteWorkspaceCommand(
  context: PaletteCommandRunnerContext,
  value: string,
): Promise<boolean> {
  if (value === "refresh") {
    if (context.activeTab) {
      await context.refreshPrefix(context.activeTab);
    }
    return true;
  }
  if (value === "new-tab") {
    await context.openNewTab();
    return true;
  }
  if (value === "close-tab") {
    await context.closeActiveTab();
    return true;
  }
  if (value === "focus-path") {
    context.focusPathInput();
    return true;
  }
  if (value === "toggle-inspector") {
    await context.toggleInspector();
    return true;
  }
  if (value === "toggle-transfers") {
    await context.toggleTransferDrawer();
    return true;
  }
  if (value === "cycle-theme") {
    cycleThemeMode();
    return true;
  }
  const themeMode = paletteActionThemeMode(value);
  if (themeMode) {
    setThemeMode(themeMode);
    return true;
  }
  if (value === "open-diagnostics") {
    await context.setDiagnosticsOpen(true);
    return true;
  }
  if (value === "close-diagnostics") {
    await context.setDiagnosticsOpen(false);
    return true;
  }
  return false;
}
