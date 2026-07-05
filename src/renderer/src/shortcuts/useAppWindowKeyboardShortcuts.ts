import { useEffect } from "react";
import { createAppKeyboardShortcutListener } from "./appKeyboardShortcutListener.js";
import type { AppKeyboardShortcutListenerOptions } from "./appKeyboardShortcutTypes.js";

export function useAppWindowKeyboardShortcuts(options: AppKeyboardShortcutListenerOptions): void {
  useEffect(() => {
    const listener = createAppKeyboardShortcutListener(options);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  });
}
