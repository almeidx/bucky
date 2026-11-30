import type { HotkeyChord, UseHotkeyCommonOptions } from "@tanstack/react-hotkeys";
import { useHotkeys } from "@tanstack/react-hotkeys";

export function useControlOrMetaHotkeys(key: string, callback: () => void, options?: UseHotkeyCommonOptions): void {
	useHotkeys(
		[
			{ hotkey: `Control+${key}` as HotkeyChord, callback: () => callback() },
			{ hotkey: `Meta+${key}` as HotkeyChord, callback: () => callback() },
		],
		options,
	);
}
