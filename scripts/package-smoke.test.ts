import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const smokeScriptPath = fileURLToPath(new URL("./package-smoke.mjs", import.meta.url));
const successMessage = "Verified packaged app launches renderer and exits:";
const writeReadyMarker = 'printf "%s\\n" \'{"title":"Bucky"}\' > "$BUCKY_E2E_READY_FILE"';
const recordPid = 'printf "%s" "$$" > "${0%/*}/../../pid"';
// The fixture's PATH holds no host commands; `exec` keeps the recorded pid and any ignored signal.
const block = "PATH=/usr/bin:/bin exec sleep 60";

/** Runs the real script against a shell script standing in for the packaged app. */
async function runSmokeCommand(
	executableContents: string,
	options: { env?: Record<string, string>; executable?: boolean; xvfbRun?: string } = {},
) {
	const root = await mkdtemp(join(tmpdir(), "bucky-package-smoke-command-"));
	try {
		await mkdir(join(root, "release", "linux-unpacked"), { recursive: true });
		await mkdir(join(root, "tmp"));
		await mkdir(join(root, "bin"));
		await writeFile(
			join(root, "package.json"),
			JSON.stringify({ build: { productName: "Bucky" }, name: "bucky", version: "0.1.0" }),
		);
		const executablePath = join(root, "release", "linux-unpacked", "bucky");
		await writeFile(executablePath, executableContents, { mode: options.executable === false ? 0o644 : 0o755 });
		if (options.xvfbRun) {
			await writeFile(join(root, "bin", "xvfb-run"), options.xvfbRun, { mode: 0o755 });
		}

		const result = spawnSync(process.execPath, [smokeScriptPath], {
			cwd: root,
			encoding: "utf8",
			env: {
				...process.env,
				BUCKY_PACKAGE_READY_TIMEOUT_MS: "10000",
				// Keep host xvfb-run installations out of the fixture's command discovery.
				PATH: options.xvfbRun ? `${join(root, "bin")}:${process.env.PATH}` : join(root, "bin"),
				TMPDIR: join(root, "tmp"),
				...options.env,
			},
			killSignal: "SIGKILL",
			timeout: 15_000,
		});
		const recorded = async (name: string) => readFile(join(root, name), "utf8").catch(() => undefined);
		const pid = Number(await recorded("pid"));
		return {
			...result,
			executablePath,
			launch: await recorded("launch"),
			leftoverTempEntries: await readdir(join(root, "tmp")),
			appRan: pid > 0,
			appStillRunning: pid > 0 && isRunning(pid),
		};
	} finally {
		await rm(root, { force: true, recursive: true });
	}
}

function isRunning(pid: number): boolean {
	try {
		process.kill(pid, 0);
		return true;
	} catch {
		return false;
	}
}

function fixture(...lines: string[]): string {
	return ["#!/bin/sh", ...lines, ""].join("\n");
}

describe("package smoke command", () => {
	it("exits successfully after readiness and normal process termination", async () => {
		const result = await runSmokeCommand(fixture(writeReadyMarker, "exit 0"));

		expect(result.error).toBeUndefined();
		expect(result.signal).toBeNull();
		expect(result.stderr).toBe("");
		expect(result.status).toBe(0);
		expect(result.stdout).toContain(`${successMessage} ${result.executablePath}`);
		expect(result.leftoverTempEntries).toEqual([]);
	});

	it("launches the app in an isolated test environment with a private profile", async () => {
		const result = await runSmokeCommand(
			fixture(
				'printf "%s\\n" "$*" "$BUCKY_E2E_MOCK" "$NODE_ENV" "$BUCKY_E2E_QUIT_AFTER_READY" "$XDG_CONFIG_HOME" "$BUCKY_E2E_READY_FILE" > "${0%/*}/../../launch"',
				writeReadyMarker,
			),
		);

		expect(result.status).toBe(0);
		const [args, mock, nodeEnv, quitAfterReady, configHome, readyFile] = result.launch!.split("\n");
		const tempDir = readyFile!.slice(0, -"/ready.json".length);
		expect(tempDir).toMatch(/\/tmp\/bucky-package-smoke-[^/]+$/u);
		expect(args).toBe(`--ozone-platform=x11 --no-sandbox --user-data-dir=${tempDir}/electron-user-data`);
		expect([mock, nodeEnv, quitAfterReady]).toEqual(["1", "test", "1"]);
		expect(configHome).toBe(`${tempDir}/config`);
	});

	it("wraps the launch in xvfb-run when it is installed", async () => {
		const result = await runSmokeCommand(fixture(writeReadyMarker), {
			xvfbRun: fixture('printf "%s\\n" "$1" "$2" > "${0%/*}/../launch"', "shift", 'exec "$@"'),
		});

		expect(result.stderr).toBe("");
		expect(result.status).toBe(0);
		expect(result.launch).toBe(`-a\n${result.executablePath}\n`);
	});

	it.each([
		{ diagnostic: "code 1", exitCommand: "exit 1", scenario: "a nonzero exit" },
		{ diagnostic: "SIGTERM", exitCommand: "kill -TERM $$", scenario: "termination by a signal" },
	])("exits nonzero when readiness is followed by $scenario", async ({ diagnostic, exitCommand }) => {
		const result = await runSmokeCommand(fixture(writeReadyMarker, exitCommand));

		expect(result.error).toBeUndefined();
		expect(result.signal).toBeNull();
		expect(result.status).toBe(1);
		expect(result.stdout).not.toContain(successMessage);
		expect(result.stderr).toContain(diagnostic);
		expect(result.leftoverTempEntries).toEqual([]);
	});

	it("exits nonzero when the executable's interpreter cannot be spawned", async () => {
		const result = await runSmokeCommand("#!/bucky-smoke-fixture-missing-interpreter\n");

		expect(result.error).toBeUndefined();
		expect(result.signal).toBeNull();
		expect(result.status).toBe(1);
		expect(result.stdout).not.toContain(successMessage);
		expect(result.stderr).toContain("ENOENT");
	});

	it("reports the app's output when it exits cleanly without ever becoming ready", async () => {
		const result = await runSmokeCommand(fixture('echo "renderer failed to load"', 'echo "gpu crashed" >&2', "exit 0"));

		expect(result.status).toBe(1);
		expect(result.stdout).not.toContain(successMessage);
		expect(result.stderr).toContain("Packaged app exited before renderer readiness (code 0, signal null).");
		expect(result.stderr).toContain("renderer failed to load");
		expect(result.stderr).toContain("gpu crashed");
	});

	it("times out, reports captured output and terminates an app that never becomes ready", async () => {
		const result = await runSmokeCommand(fixture(recordPid, 'echo "still starting"', block), {
			env: { BUCKY_PACKAGE_READY_TIMEOUT_MS: "300" },
		});

		expect(result.status).toBe(1);
		expect(result.stderr).toContain("Timed out waiting for packaged app renderer readiness.");
		expect(result.stderr).toContain("still starting");
		expect(result.appStillRunning).toBe(false);
		expect(result.leftoverTempEntries).toEqual([]);
	});

	it("rejects a renderer that reports another title and terminates the app", async () => {
		const result = await runSmokeCommand(
			fixture(recordPid, 'printf "%s\\n" \'{"title":"Unexpected"}\' > "$BUCKY_E2E_READY_FILE"', block),
		);

		expect(result.status).toBe(1);
		expect(result.stdout).not.toContain(successMessage);
		expect(result.stderr).toContain("Packaged app renderer reported unexpected title: Unexpected");
		expect(result.appStillRunning).toBe(false);
		expect(result.leftoverTempEntries).toEqual([]);
	});

	it("kills an app that ignores termination during cleanup", async () => {
		const result = await runSmokeCommand(fixture("trap '' TERM", recordPid, 'echo "ignoring TERM"', block), {
			env: { BUCKY_PACKAGE_READY_TIMEOUT_MS: "300" },
		});

		expect(result.error).toBeUndefined();
		expect(result.status).toBe(1);
		expect(result.stderr).toContain("Timed out waiting for packaged app renderer readiness.");
		expect(result.appStillRunning).toBe(false);
		expect(result.leftoverTempEntries).toEqual([]);
	});

	it.each(["0", "1.5", "soon"])("rejects the readiness timeout override %j", async (value) => {
		const result = await runSmokeCommand(fixture(recordPid, writeReadyMarker), {
			env: { BUCKY_PACKAGE_READY_TIMEOUT_MS: value },
		});

		expect(result.status).toBe(1);
		expect(result.stderr).toContain("BUCKY_PACKAGE_READY_TIMEOUT_MS must be a positive integer.");
		expect(result.appStillRunning).toBe(false);
	});

	it("fails before launching when the packaged app is not executable", async () => {
		const result = await runSmokeCommand(fixture(recordPid, writeReadyMarker), { executable: false });

		expect(result.status).toBe(1);
		expect(result.stderr).toContain("EACCES");
		expect(result.appRan).toBe(false);
		expect(result.leftoverTempEntries).toEqual([]);
	});
});
