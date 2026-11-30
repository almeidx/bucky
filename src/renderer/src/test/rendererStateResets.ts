import { HotkeyManager, KeyStateTracker } from "@tanstack/react-hotkeys";
import { toast } from "sonner";
import { resetAppSession } from "../state/appSession.js";
import { setThemeMode } from "../state/themeModeStore.js";

export function resetRendererStores(): void {
	resetAppSession();
}

export function resetRendererSingletons(): void {
	resetRendererStores();
	setThemeMode("system");
	toast.dismiss();
	HotkeyManager.resetInstance();
	KeyStateTracker.resetInstance();
}
