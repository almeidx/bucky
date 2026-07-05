import { themeModeStore } from "./themeModeStoreCore.js";

export function cycleThemeMode(): void {
  themeModeStore.actions.cycleThemeMode();
}
