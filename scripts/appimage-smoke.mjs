#!/usr/bin/env node
import { spawn, spawnSync } from "node:child_process";
import { constants } from "node:fs";
import { readFileSync } from "node:fs";
import { access, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import process from "node:process";
import { electronTestEnvironment, electronUserDataSwitch, X11_OZONE_SWITCH } from "./electron-test-launch.mjs";
import { resolvePackagedPaths } from "./verify-appimage.mjs";

const defaultReadyTimeoutMs = 60_000;
const exitTimeoutMs = 10_000;

// Share one retained outcome across readiness, exit validation, and cleanup. The
// promise always fulfills so an early spawn failure cannot reject unobserved.
const childLifecycles = new WeakMap();

function trackChild(child) {
	const existing = childLifecycles.get(child);
	if (existing) {
		return existing;
	}
	const lifecycle = { result: undefined, completion: undefined };
	lifecycle.completion = new Promise((resolve) => {
		const finish = (result) => {
			if (!lifecycle.result) {
				lifecycle.result = result;
				resolve(result);
			}
		};
		child.once("exit", (code, signal) => finish({ code, signal }));
		child.on("error", (error) => finish({ error }));
		if (child.exitCode != null || child.signalCode != null) {
			finish({ code: child.exitCode, signal: child.signalCode });
		}
	});
	childLifecycles.set(child, lifecycle);
	return lifecycle;
}

function exitFailure(result) {
	if (!result) {
		return undefined;
	}
	if (result.error) {
		return result.error;
	}
	if (result.code !== 0 || result.signal !== null) {
		return new Error(`AppImage exited unsuccessfully (code ${String(result.code)}, signal ${String(result.signal)}).`);
	}
	return undefined;
}

function waitForReadyMarker(path, child, timeoutMs) {
	const lifecycle = trackChild(child);
	let output = "";
	const captureOutput = (chunk) => {
		output += String(chunk);
	};
	child.stdout?.on("data", captureOutput);
	child.stderr?.on("data", captureOutput);

	return new Promise((resolve, reject) => {
		let settled = false;
		const cleanup = () => {
			settled = true;
			clearInterval(interval);
			clearTimeout(timeout);
			child.stdout?.off("data", captureOutput);
			child.stderr?.off("data", captureOutput);
		};
		const fail = (error) => {
			if (!settled) {
				cleanup();
				reject(error);
			}
		};
		const failWithOutput = (error) => {
			fail(new Error(`${error.message}\n${output}`, { cause: error }));
		};
		const readMarker = () =>
			readFile(path, "utf8")
				.then((content) => {
					if (!settled) {
						const failure = exitFailure(lifecycle.result);
						if (failure) {
							failWithOutput(failure);
							return;
						}
						cleanup();
						resolve(content);
					}
				})
				.catch((error) => {
					const failure = exitFailure(lifecycle.result);
					if (failure) {
						failWithOutput(failure);
					} else if (lifecycle.result) {
						fail(
							new Error(
								`AppImage exited before renderer readiness (code ${String(lifecycle.result.code)}, signal ${String(lifecycle.result.signal)}).\n${output}`,
							),
						);
					} else if (error?.code !== "ENOENT") {
						fail(error);
					}
				});
		const interval = setInterval(() => void readMarker(), 100);
		const timeout = setTimeout(() => {
			fail(new Error(`Timed out waiting for AppImage renderer readiness.\n${output}`));
		}, timeoutMs);
		void lifecycle.completion.then((result) => {
			if (settled) {
				return;
			}
			const failure = exitFailure(result);
			if (failure) {
				failWithOutput(failure);
			} else {
				void readMarker();
			}
		});
	});
}

function waitForExit(child, timeoutMs) {
	const lifecycle = trackChild(child);
	return new Promise((resolve, reject) => {
		const timeout = setTimeout(() => {
			reject(new Error("Timed out waiting for AppImage process to exit."));
		}, timeoutMs);
		void lifecycle.completion.then((result) => {
			clearTimeout(timeout);
			const failure = exitFailure(result);
			if (failure) {
				reject(failure);
			} else {
				resolve();
			}
		});
	});
}

function appImageSmokeCommand(appImagePath, extraArgs) {
	const linux = process.platform === "linux";
	const appArgs = linux ? [X11_OZONE_SWITCH, "--no-sandbox", ...extraArgs] : extraArgs;
	if (linux && hasCommand("xvfb-run")) {
		return { args: ["-a", appImagePath, ...appArgs], command: "xvfb-run" };
	}
	return { args: appArgs, command: appImagePath };
}

function appImageSmokeEnvironment(tempDir, readyFile) {
	return {
		...electronTestEnvironment(tempDir, process.env),
		BUCKY_E2E_QUIT_AFTER_READY: "1",
		BUCKY_E2E_READY_FILE: readyFile,
	};
}

async function smokeTestAppImage() {
	const root = process.cwd();
	const packageMetadata = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
	const { appImagePath } = resolvePackagedPaths(root, packageMetadata);
	await access(appImagePath, constants.X_OK);

	const tempDir = await mkdtemp(join(tmpdir(), "bucky-appimage-smoke-"));
	const readyFile = join(tempDir, "ready.json");
	let child;
	let lifecycle;
	let cleanupError;
	try {
		const { command, args } = appImageSmokeCommand(appImagePath, [electronUserDataSwitch(tempDir)]);
		child = spawn(command, args, {
			env: appImageSmokeEnvironment(tempDir, readyFile),
			stdio: ["ignore", "pipe", "pipe"],
		});
		lifecycle = trackChild(child);

		const marker = JSON.parse(
			await waitForReadyMarker(
				readyFile,
				child,
				appImageSmokeTimeout("BUCKY_APPIMAGE_READY_TIMEOUT_MS", defaultReadyTimeoutMs),
			),
		);
		// Independent of the app's own constants on purpose: this is what the packaged renderer must report.
		if (marker.title !== "Bucky") {
			throw new Error(`AppImage renderer reported unexpected title: ${String(marker.title)}`);
		}
		if (!lifecycle.result) {
			await waitForExit(child, exitTimeoutMs);
		}
		const failure = exitFailure(lifecycle.result);
		if (failure) {
			throw failure;
		}
		if (!lifecycle.result) {
			throw new Error("AppImage process did not report an exit result.");
		}
	} finally {
		try {
			if (child && !lifecycle.result) {
				child.kill("SIGTERM");
				await waitForExit(child, 2_000).catch(() => {
					if (!lifecycle.result) {
						child.kill("SIGKILL");
					}
				});
			}
		} catch (error) {
			cleanupError = error;
		}
		try {
			await rm(tempDir, { force: true, recursive: true });
		} catch (error) {
			cleanupError ??= error;
		}
	}
	if (cleanupError) {
		throw cleanupError;
	}
	console.log(`Verified AppImage launches renderer and exits: ${appImagePath}`);
}

function hasCommand(command) {
	return spawnSync("sh", ["-c", `command -v ${shellQuote(command)} >/dev/null 2>&1`]).status === 0;
}

function appImageSmokeTimeout(name, fallback) {
	const raw = process.env[name];
	if (raw === undefined || raw === "") {
		return fallback;
	}
	const value = Number(raw);
	if (!Number.isSafeInteger(value) || value <= 0) {
		throw new Error(`${name} must be a positive integer.`);
	}
	return value;
}

function shellQuote(value) {
	return `'${value.replaceAll("'", "'\\''")}'`;
}

await smokeTestAppImage();
