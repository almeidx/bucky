import { HotkeyManager, KeyStateTracker } from "@tanstack/react-hotkeys";
import { cleanup } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach } from "vitest";
import { resetAppSession } from "../state/appSession.js";
import { setThemeMode } from "../state/themeModeStore.js";

if (typeof Element !== "undefined" && typeof Element.prototype.getAnimations !== "function") {
	Element.prototype.getAnimations = () => [];
}

afterEach(() => {
	cleanup();
	resetAppSession();
	setThemeMode("system");
	toast.dismiss();
	HotkeyManager.resetInstance();
	KeyStateTracker.resetInstance();
});
