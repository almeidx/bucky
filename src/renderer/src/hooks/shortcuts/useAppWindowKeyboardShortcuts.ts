import { useEffect } from "react";
import { createAppKeyboardShortcutListener } from "../../shortcuts/appKeyboardShortcutListener.js";
import type { AppKeyboardShortcutListenerOptions } from "../../shortcuts/appKeyboardShortcutTypes.js";

export function useAppWindowKeyboardShortcuts(options: AppKeyboardShortcutListenerOptions): void {
  useEffect(() => {
    const listener = createAppKeyboardShortcutListener(options);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  });
}
