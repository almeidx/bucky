import { themeModeStore, type ThemeMode } from "./themeModeStoreCore.js";

export function cycleThemeMode(): void {
  themeModeStore.actions.cycleThemeMode();
}

export function setThemeMode(mode: ThemeMode): void {
  themeModeStore.actions.setThemeMode(mode);
}
