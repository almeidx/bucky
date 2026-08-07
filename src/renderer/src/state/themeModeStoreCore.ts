import { createStore } from "@tanstack/react-store";

export type ThemeMode = "system" | "light" | "dark";

const THEME_MODE_STORAGE_KEY = "bucky.themeMode";

export const themeModeStore = createStore(loadThemeMode(), (store) => ({
  cycleThemeMode(): void {
    store.setState((mode) => nextThemeMode(mode));
  },
  setThemeMode(mode: ThemeMode): void {
    store.setState(() => mode);
  },
}));

export function themeModeLabel(mode: ThemeMode): string {
  if (mode === "system") {
    return "System";
  }
  if (mode === "light") {
    return "Light";
  }
  return "Dark";
}

export function loadThemeMode(): ThemeMode {
  try {
    const value = window.localStorage.getItem(THEME_MODE_STORAGE_KEY);
    return themeModeFromValue(value) ?? "system";
  } catch {
    return "system";
  }
}

export function themeModeFromValue(value: unknown): ThemeMode | undefined {
  return value === "system" || value === "light" || value === "dark" ? value : undefined;
}

function nextThemeMode(mode: ThemeMode): ThemeMode {
  if (mode === "system") {
    return "light";
  }
  if (mode === "light") {
    return "dark";
  }
  return "system";
}
