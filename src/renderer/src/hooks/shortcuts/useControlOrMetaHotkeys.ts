import {
  useHotkeys,
  type UseHotkeyDefinition,
  type UseHotkeyOptions,
} from "@tanstack/react-hotkeys";

export function useControlOrMetaHotkeys(
  key: string,
  callback: () => void,
  options?: UseHotkeyOptions,
): void {
  useHotkeys(
    [
      { hotkey: `Control+${key}` as UseHotkeyDefinition["hotkey"], callback: () => callback() },
      { hotkey: `Meta+${key}` as UseHotkeyDefinition["hotkey"], callback: () => callback() },
    ],
    options,
  );
}
