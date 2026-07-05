import { useEffect } from "react";
import { useSelector } from "@tanstack/react-store";
import { themeModeStore, type ThemeMode } from "./themeModeStoreCore.js";

const THEME_MODE_STORAGE_KEY = "bucky.themeMode";

export function useThemeMode(): ThemeMode {
  return useSelector(themeModeStore);
}

export function useThemeModeSync(): void {
  const mode = useThemeMode();

  useEffect(() => {
    applyThemeMode(mode);
  }, [mode]);
}

function applyThemeMode(mode: ThemeMode): void {
  document.documentElement.dataset.theme = mode;
  document.documentElement.style.colorScheme = mode === "system" ? "light dark" : mode;
  try {
    window.localStorage.setItem(THEME_MODE_STORAGE_KEY, mode);
  } catch {
    // Local storage can be unavailable in restricted renderers; the in-memory mode still applies.
  }
}
