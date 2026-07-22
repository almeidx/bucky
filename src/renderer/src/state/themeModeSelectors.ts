import { useEffect } from "react";
import { useSelector } from "@tanstack/react-store";
import { themeModeStore, type ThemeMode } from "./themeModeStoreCore.js";

const THEME_MODE_STORAGE_KEY = "bucky.themeMode";

export function useThemeMode(): ThemeMode {
  return useSelector(themeModeStore);
}

export function useThemeModeSync(): void {
  const mode = useThemeMode();

  useEffect(() => applyThemeMode(mode), [mode]);
}

function applyThemeMode(mode: ThemeMode): () => void {
  const root = document.documentElement;
  const colorSchemeQuery =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-color-scheme: dark)")
      : undefined;
  const syncDarkClass = (): void => {
    root.classList.toggle(
      "dark",
      mode === "dark" || (mode === "system" && colorSchemeQuery?.matches === true),
    );
  };

  root.dataset.theme = mode;
  root.style.colorScheme = mode === "system" ? "light dark" : mode;
  syncDarkClass();
  if (mode === "system") {
    colorSchemeQuery?.addEventListener("change", syncDarkClass);
  }

  try {
    window.localStorage.setItem(THEME_MODE_STORAGE_KEY, mode);
  } catch {
    // Local storage can be unavailable in restricted renderers; the in-memory mode still applies.
  }

  return () => {
    colorSchemeQuery?.removeEventListener("change", syncDarkClass);
  };
}
