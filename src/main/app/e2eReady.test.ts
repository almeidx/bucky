import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { markE2eRendererReady } from "./e2eReady.js";

const envNames = ["BUCKY_E2E_MOCK", "BUCKY_E2E_QUIT_AFTER_READY", "BUCKY_E2E_READY_FILE", "NODE_ENV"] as const;
const MARKER_CONTENT = '{\n  "readyAt": "2026-06-13T12:00:00.000Z",\n  "title": "Bucky"\n}\n';

describe("E2E renderer readiness marker", () => {
	const originalE2eMock = process.env.BUCKY_E2E_MOCK;
	const originalNodeEnv = process.env.NODE_ENV;
	const originalQuitAfterReady = process.env.BUCKY_E2E_QUIT_AFTER_READY;
	const originalReadyFile = process.env.BUCKY_E2E_READY_FILE;
	const tempRoots: string[] = [];

	afterEach(async () => {
		vi.useRealTimers();
		restoreEnv("BUCKY_E2E_MOCK", originalE2eMock);
		restoreEnv("BUCKY_E2E_QUIT_AFTER_READY", originalQuitAfterReady);
		restoreEnv("BUCKY_E2E_READY_FILE", originalReadyFile);
		restoreEnv("NODE_ENV", originalNodeEnv);
		await Promise.all(tempRoots.splice(0).map((root) => rm(root, { force: true, recursive: true })));
	});

	async function makeReadyFilePath(): Promise<string> {
		const root = await mkdtemp(join(tmpdir(), "bucky-e2e-ready-"));
		tempRoots.push(root);
		return join(root, "ready.json");
	}

	function setEnv(env: Partial<Record<(typeof envNames)[number], string>>): void {
		for (const name of envNames) restoreEnv(name, env[name]);
	}

	function makeApp(): { quit: ReturnType<typeof vi.fn<() => void>> } {
		return { quit: vi.fn<() => void>() };
	}

	function makeWindow(): {
		webContents: { getTitle: ReturnType<typeof vi.fn<() => string>> };
	} {
		return { webContents: { getTitle: vi.fn<() => string>(() => "Bucky") } };
	}

	it.each([
		{
			name: "outside the explicit test mock environment",
			env: { BUCKY_E2E_READY_FILE: "/tmp/ready.json", NODE_ENV: "test" },
		},
		{
			name: "when the readiness marker path is blank",
			env: { BUCKY_E2E_MOCK: "1", BUCKY_E2E_READY_FILE: "  ", NODE_ENV: "test" },
		},
	])("stays inactive $name", async ({ env }) => {
		const app = makeApp();
		const window = makeWindow();
		setEnv(env);

		await expect(markE2eRendererReady({ app, window })).resolves.toBe(false);

		expect(window.webContents.getTitle).not.toHaveBeenCalled();
		expect(app.quit).not.toHaveBeenCalled();
	});

	it.each([
		{ name: "without quitting the app", quitAfterReady: undefined, quitCalls: 0 },
		{ name: "and quits after readiness", quitAfterReady: "1", quitCalls: 1 },
	])("writes a private renderer-ready marker $name", async ({ quitAfterReady, quitCalls }) => {
		const readyFile = await makeReadyFilePath();
		const app = makeApp();
		const window = makeWindow();
		setEnv({
			BUCKY_E2E_MOCK: "1",
			BUCKY_E2E_QUIT_AFTER_READY: quitAfterReady,
			BUCKY_E2E_READY_FILE: readyFile,
			NODE_ENV: "test",
		});
		vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-06-13T12:00:00.000Z") });

		await expect(markE2eRendererReady({ app, window })).resolves.toBe(true);

		await new Promise<void>((resolve) => {
			setImmediate(resolve);
		});

		await expect(readFile(readyFile, "utf8")).resolves.toBe(MARKER_CONTENT);
		expect((await stat(readyFile)).mode & 0o777).toBe(0o600);
		expect(app.quit).toHaveBeenCalledTimes(quitCalls);
	});

	it("can use process environment and wall-clock readiness metadata", async () => {
		const readyFile = await makeReadyFilePath();
		const app = makeApp();
		const window = makeWindow();
		setEnv({ BUCKY_E2E_MOCK: "1", BUCKY_E2E_READY_FILE: readyFile, NODE_ENV: "test" });

		await expect(markE2eRendererReady({ app, window })).resolves.toBe(true);

		const marker = JSON.parse(await readFile(readyFile, "utf8")) as {
			readyAt?: unknown;
			title?: unknown;
		};
		expect(typeof marker.readyAt).toBe("string");
		expect(Number.isNaN(Date.parse(marker.readyAt as string))).toBe(false);
		expect(marker.title).toBe("Bucky");
		expect(app.quit).not.toHaveBeenCalled();
	});
});

function restoreEnv(name: string, value: string | undefined): void {
	if (value === undefined) {
		delete process.env[name];
		return;
	}
	process.env[name] = value;
}
