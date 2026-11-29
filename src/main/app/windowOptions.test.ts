import { describe, expect, it } from "vitest";
import { createMainWindowOptions } from "./windowOptions.js";

describe("main window options", () => {
	it("keeps the renderer context isolated with explicit Chromium security defaults", () => {
		const options = createMainWindowOptions("/opt/bucky/preload/index.cjs");

		expect(options).toEqual(
			expect.objectContaining({
				title: "Bucky",
				width: 1360,
				height: 860,
				minWidth: 960,
				minHeight: 640,
				useContentSize: true,
				backgroundColor: "#f4f7fb",
			}),
		);
		expect(options.webPreferences).toEqual(
			expect.objectContaining({
				preload: "/opt/bucky/preload/index.cjs",
				contextIsolation: true,
				nodeIntegration: false,
				sandbox: true,
				webSecurity: true,
				allowRunningInsecureContent: false,
			}),
		);
	});

	it("hides only windows explicitly created in background mode", () => {
		const foreground = createMainWindowOptions("/opt/bucky/preload/index.cjs");
		const background = createMainWindowOptions("/opt/bucky/preload/index.cjs", {
			background: true,
		});

		expect(foreground).not.toHaveProperty("show");
		expect(foreground.webPreferences).not.toHaveProperty("backgroundThrottling");
		expect(background).toHaveProperty("show", false);
		expect(background.webPreferences).toHaveProperty("backgroundThrottling", false);
	});
});
