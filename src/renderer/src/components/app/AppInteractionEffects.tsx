import { useEffect } from "react";
import { useNativeMenuCommands, useNativeMenuState } from "../../commands/nativeMenu.js";
import { useAppKeyboardShortcuts } from "../../shortcuts/useAppKeyboardShortcuts.js";
import { navigateFromMouseButton, suppressNativeHistoryNavigation } from "../browser/navigation/browserNavigation.js";

// The app's window-level input: keyboard shortcuts, native menu commands and
// the mouse back/forward buttons. It is mounted beside the shell rather than in
// it for two reasons. Shortcuts and the native menu re-render whenever a
// transient surface opens (`useHotkeys` is enabled from that state, and the
// native menu pushes its enablement to the main process), which must not
// re-render the shell. And the native menu listener has to be registered while
// the boot screen is up, so commands sent before the snapshot loads are
// received and ignored rather than missed. The component renders nothing.
export function AppInteractionEffects(): null {
	useAppKeyboardShortcuts();
	useNativeMenuState();
	useNativeMenuCommands();
	useBrowserHistoryMouseButtons();
	return null;
}

function useBrowserHistoryMouseButtons(): void {
	useEffect(() => {
		window.addEventListener("mousedown", suppressNativeHistoryNavigation, { capture: true });
		window.addEventListener("mouseup", navigateFromMouseButton, { capture: true });
		window.addEventListener("auxclick", navigateFromMouseButton, { capture: true });
		return () => {
			window.removeEventListener("mousedown", suppressNativeHistoryNavigation, { capture: true });
			window.removeEventListener("mouseup", navigateFromMouseButton, { capture: true });
			window.removeEventListener("auxclick", navigateFromMouseButton, { capture: true });
		};
	}, []);
}
