import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test as base, type ElectronApplication, type Page } from "@playwright/test";
import { electronTestEnvironment, electronUserDataSwitch, X11_OZONE_SWITCH } from "../scripts/electron-test-launch.mjs";
import type { E2eMockEnv } from "../src/preload/e2eMockFixtures.js";

interface BuckyE2eApp {
	app: ElectronApplication;
	page: Page;
}

/**
 * `launchBucky` starts Electron from the checkout against the mock preload bridge and hands back
 * the app with its first window. Whatever a test launched is closed, and its temporary profile
 * removed, when the test ends.
 */
export const test = base.extend<{ launchBucky: (mockEnv?: E2eMockEnv) => Promise<BuckyE2eApp> }>({
	launchBucky: async ({ playwright }, use) => {
		const tempDir = await mkdtemp(join(tmpdir(), "bucky-e2e-"));
		const apps: ElectronApplication[] = [];
		try {
			await use(async (mockEnv = {}) => {
				const env: Record<string, string> = {
					...electronTestEnvironment(tempDir),
					BUCKY_E2E_BACKGROUND: "1",
					...mockEnv,
				};
				delete env.WAYLAND_DISPLAY;
				const app = await playwright._electron.launch({
					args: [X11_OZONE_SWITCH, electronUserDataSwitch(tempDir), resolve(".")],
					env,
				});
				apps.push(app);
				return { app, page: await app.firstWindow() };
			});
		} finally {
			try {
				await Promise.all(apps.map((app) => app.close()));
			} finally {
				await rm(tempDir, { recursive: true, force: true });
			}
		}
	},
});
