import { HotkeyManager, KeyStateTracker } from "@tanstack/react-hotkeys";
import { toast } from "sonner";
import { resetCommandPaletteReturnFocus } from "../components/command/commandPaletteFocusTarget.js";
import { resetObjectOperationReturnFocus } from "../components/dialogs/dialogReturnFocus.js";
import { resetAppSession } from "../state/appSession.js";
import { setThemeMode } from "../state/themeModeStore.js";

export function resetRendererStores(): void {
	resetAppSession();
	resetCommandPaletteReturnFocus();
	resetObjectOperationReturnFocus();
}

export function resetRendererSingletons(): void {
	resetRendererStores();
	setThemeMode("system");
	toast.dismiss();
	HotkeyManager.resetInstance();
	KeyStateTracker.resetInstance();
}
