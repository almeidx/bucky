import { join } from "node:path";
import process from "node:process";

// Test launches use the X11 backend so they also run under Xvfb.
export const X11_OZONE_SWITCH = "--ozone-platform=x11";

/**
 * The environment every test launch of the app shares, whether Playwright starts Electron from
 * the checkout or the smoke test starts the packaged AppImage: the mock preload bridge, X11
 * rendering, and config, state and runtime directories confined to `tempDir`.
 *
 * @param {string} tempDir
 * @param {NodeJS.ProcessEnv} [baseEnv]
 * @returns {Record<string, string>}
 */
export function electronTestEnvironment(tempDir, baseEnv = process.env) {
	return {
		...Object.fromEntries(Object.entries(baseEnv).filter((entry) => typeof entry[1] === "string")),
		BUCKY_E2E_MOCK: "1",
		ELECTRON_DISABLE_SECURITY_WARNINGS: "true",
		ELECTRON_OZONE_PLATFORM_HINT: "x11",
		GDK_BACKEND: "x11",
		NODE_ENV: "test",
		XDG_CONFIG_HOME: join(tempDir, "config"),
		XDG_RUNTIME_DIR: join(tempDir, "runtime"),
		XDG_STATE_HOME: join(tempDir, "state"),
	};
}

/**
 * Keeps the Chromium profile of a test launch inside `tempDir` as well.
 *
 * @param {string} tempDir
 */
export function electronUserDataSwitch(tempDir) {
	return `--user-data-dir=${join(tempDir, "electron-user-data")}`;
}
