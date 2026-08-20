import { createStore, useSelector } from "@tanstack/react-store";
import { useEffect } from "react";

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

export function cycleThemeMode(): void {
  themeModeStore.actions.cycleThemeMode();
}

export function setThemeMode(mode: ThemeMode): void {
  themeModeStore.actions.setThemeMode(mode);
}

export function useThemeMode(): ThemeMode {
  return useSelector(themeModeStore);
}

export function useThemeModeSync(): void {
  const mode = useThemeMode();

  useEffect(() => applyThemeMode(mode), [mode]);
}

export function applyInitialThemeMode(): void {
  const mode = themeModeStore.state;
  const colorSchemeQuery =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-color-scheme: dark)")
      : undefined;
  applyThemeModeAppearance(mode, colorSchemeQuery);
}

function applyThemeMode(mode: ThemeMode): () => void {
  const colorSchemeQuery =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-color-scheme: dark)")
      : undefined;
  const syncDarkClass = applyThemeModeAppearance(mode, colorSchemeQuery);

  if (mode === "system") {
    colorSchemeQuery?.addEventListener("change", syncDarkClass);
  }

  return () => {
    colorSchemeQuery?.removeEventListener("change", syncDarkClass);
  };
}

function applyThemeModeAppearance(mode: ThemeMode, colorSchemeQuery?: MediaQueryList): () => void {
  const root = document.documentElement;
  const syncDarkClass = (): void => {
    root.classList.toggle(
      "dark",
      mode === "dark" || (mode === "system" && colorSchemeQuery?.matches === true),
    );
  };

  root.dataset.theme = mode;
  root.style.colorScheme = mode === "system" ? "light dark" : mode;
  syncDarkClass();

  try {
    window.localStorage.setItem(THEME_MODE_STORAGE_KEY, mode);
  } catch {
    // Local storage can be unavailable in restricted renderers; the in-memory mode still applies.
  }

  return syncDarkClass;
}
