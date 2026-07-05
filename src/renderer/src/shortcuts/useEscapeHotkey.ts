import { useHotkey, type UseHotkeyOptions } from "@tanstack/react-hotkeys";

interface EscapeHotkeyOptions {
  enabled?: boolean;
  onEscape(): void;
  preventDefault?: boolean;
}

export function useEscapeHotkey({
  enabled = true,
  onEscape,
  preventDefault = true,
}: EscapeHotkeyOptions): void {
  useHotkey("Escape", () => onEscape(), {
    conflictBehavior: "allow",
    enabled,
    preventDefault,
    stopPropagation: false,
    target: documentTarget(),
  } satisfies UseHotkeyOptions);
}

function documentTarget(): Document | null {
  return typeof document === "undefined" ? null : document;
}
