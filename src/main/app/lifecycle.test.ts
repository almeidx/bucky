import type { App } from "electron";
/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import { APP_NAME, APP_VERSION } from "../../shared/constants.js";
import type { Logger } from "../logging/logger.js";
import {
	configureAppMetadata,
	createBeforeQuitHandler,
	createGuardedBoot,
	installCrashHandlers,
	installSingleInstanceGuard,
	type ErrorDialogLike,
	type CrashEvent,
	type CrashProcessLike,
} from "./lifecycle.js";

describe("main lifecycle", () => {
	it("quits immediately when another app instance owns the lock", () => {
		const app = {
			requestSingleInstanceLock: vi.fn(() => false),
			quit: vi.fn(),
			on: vi.fn(),
		};
		const boot = vi.fn();

		const acquired = installSingleInstanceGuard({
			app,
			getMainWindow: () => undefined,
			boot,
		});

		expect(acquired).toBe(false);
		expect(app.quit).toHaveBeenCalledOnce();
		expect(app.on).not.toHaveBeenCalled();
		expect(boot).not.toHaveBeenCalled();
	});

	it("boots the first instance and focuses the existing window on a second instance", () => {
		let secondInstanceListener: (() => void) | undefined;
		const app = {
			requestSingleInstanceLock: vi.fn(() => true),
			quit: vi.fn(),
			on: vi.fn((_event: "second-instance", listener: () => void) => {
				secondInstanceListener = listener;
			}),
		};
		const window = {
			isMinimized: vi.fn(() => true),
			isVisible: vi.fn(() => true),
			restore: vi.fn(),
			show: vi.fn(),
			focus: vi.fn(),
		};
		const boot = vi.fn();

		const acquired = installSingleInstanceGuard({
			app,
			getMainWindow: () => window,
			boot,
		});
		secondInstanceListener?.();

		expect(acquired).toBe(true);
		expect(boot).toHaveBeenCalledOnce();
		expect(app.quit).not.toHaveBeenCalled();
		expect(window.restore).toHaveBeenCalledOnce();
		expect(window.focus).toHaveBeenCalledOnce();
	});

	it("boots the first instance through a guarded boot function", async () => {
		const app = {
			requestSingleInstanceLock: vi.fn(() => true),
			quit: vi.fn(),
			on: vi.fn(),
		};
		const boot = vi.fn(async () => undefined);
		const dialog = { showErrorBox: vi.fn() };
		const guardedBoot = createGuardedBoot({ boot, dialog, quit: app.quit });

		const acquired = installSingleInstanceGuard({
			app,
			getMainWindow: () => undefined,
			boot: () => guardedBoot.run(),
		});
		await guardedBoot.run();

		expect(acquired).toBe(true);
		expect(boot).toHaveBeenCalledOnce();
	});

	it("ignores second-instance focus when the main window is not ready yet", () => {
		let secondInstanceListener: (() => void) | undefined;
		const app = {
			requestSingleInstanceLock: vi.fn(() => true),
			quit: vi.fn(),
			on: vi.fn((_event: "second-instance", listener: () => void) => {
				secondInstanceListener = listener;
			}),
		};
		const boot = vi.fn();

		const acquired = installSingleInstanceGuard({
			app,
			getMainWindow: () => undefined,
			boot,
		});
		secondInstanceListener?.();

		expect(acquired).toBe(true);
		expect(boot).toHaveBeenCalledOnce();
		expect(app.quit).not.toHaveBeenCalled();
	});

	it("focuses a visible existing window without restoring it", () => {
		let secondInstanceListener: (() => void) | undefined;
		const app = {
			requestSingleInstanceLock: vi.fn(() => true),
			quit: vi.fn(),
			on: vi.fn((_event: "second-instance", listener: () => void) => {
				secondInstanceListener = listener;
			}),
		};
		const window = {
			isMinimized: vi.fn(() => false),
			isVisible: vi.fn(() => true),
			restore: vi.fn(),
			show: vi.fn(),
			focus: vi.fn(),
		};

		installSingleInstanceGuard({
			app,
			getMainWindow: () => window,
			boot: vi.fn(),
		});
		secondInstanceListener?.();

		expect(window.restore).not.toHaveBeenCalled();
		expect(window.focus).toHaveBeenCalledOnce();
	});

	it("shows a hidden existing window before focusing it on a second instance", () => {
		let secondInstanceListener: (() => void) | undefined;
		const app = {
			requestSingleInstanceLock: vi.fn(() => true),
			quit: vi.fn(),
			on: vi.fn((_event: "second-instance", listener: () => void) => {
				secondInstanceListener = listener;
			}),
		};
		const window = {
			isMinimized: vi.fn(() => false),
			isVisible: vi.fn(() => false),
			restore: vi.fn(),
			show: vi.fn(),
			focus: vi.fn(),
		};

		installSingleInstanceGuard({
			app,
			getMainWindow: () => window,
			boot: vi.fn(),
		});
		secondInstanceListener?.();

		expect(window.restore).not.toHaveBeenCalled();
		expect(window.show).toHaveBeenCalledOnce();
		expect(window.focus).toHaveBeenCalledOnce();
	});
});

describe("createGuardedBoot", () => {
	it("shares a single boot across concurrent run() calls", async () => {
		const bootGate = Promise.withResolvers<void>();
		const boot = vi.fn(async () => bootGate.promise);
		const dialog = { showErrorBox: vi.fn() };
		const quit = vi.fn();
		const guardedBoot = createGuardedBoot({ boot, dialog, quit });

		const first = guardedBoot.run();
		const second = guardedBoot.run();
		bootGate.resolve();
		await first;
		await second;

		expect(boot).toHaveBeenCalledOnce();
		expect(guardedBoot.hasCompleted()).toBe(true);
	});

	it("does not re-run boot once it has already completed", async () => {
		const boot = vi.fn(async () => undefined);
		const dialog = { showErrorBox: vi.fn() };
		const quit = vi.fn();
		const guardedBoot = createGuardedBoot({ boot, dialog, quit });

		await guardedBoot.run();
		await guardedBoot.run();

		expect(boot).toHaveBeenCalledOnce();
		expect(guardedBoot.hasCompleted()).toBe(true);
	});

	it("shows a failure dialog and quits when boot rejects, then allows a retry", async () => {
		const boot = vi.fn(async () => {
			throw new Error("disk unwritable");
		});
		const dialog = { showErrorBox: vi.fn() };
		const quit = vi.fn();
		const guardedBoot = createGuardedBoot({ boot, dialog, quit });

		await guardedBoot.run();

		expect(dialog.showErrorBox).toHaveBeenCalledOnce();
		expect(dialog.showErrorBox).toHaveBeenCalledWith("Bucky failed to start", "disk unwritable");
		expect(quit).toHaveBeenCalledOnce();
		expect(guardedBoot.hasCompleted()).toBe(false);

		await guardedBoot.run();

		expect(boot).toHaveBeenCalledTimes(2);
	});

	it("shows a failure dialog and quits when boot throws synchronously", async () => {
		const boot = vi.fn((): Promise<void> => {
			throw new Error("sync");
		});
		const dialog = { showErrorBox: vi.fn() };
		const quit = vi.fn();
		const guardedBoot = createGuardedBoot({ boot, dialog, quit });

		await guardedBoot.run();

		expect(dialog.showErrorBox).toHaveBeenCalledOnce();
		expect(dialog.showErrorBox).toHaveBeenCalledWith("Bucky failed to start", "sync");
		expect(quit).toHaveBeenCalledOnce();
		expect(guardedBoot.hasCompleted()).toBe(false);
	});

	it("formats a non-Error rejection reason as a string in the dialog", async () => {
		const boot = vi.fn(async () => {
			throw "disk full";
		});
		const dialog = { showErrorBox: vi.fn() };
		const quit = vi.fn();
		const guardedBoot = createGuardedBoot({ boot, dialog, quit });

		await guardedBoot.run();

		expect(dialog.showErrorBox).toHaveBeenCalledWith("Bucky failed to start", "disk full");
	});
});

describe("main lifecycle before-quit shutdown", () => {
	it("waits for queue shutdown and temp cleanup before quitting on the first before-quit event", async () => {
		const shutdownGate = Promise.withResolvers<void>();
		const cleanupGate = Promise.withResolvers<void>();
		const cleanupStarted = Promise.withResolvers<void>();
		const quitCalled = Promise.withResolvers<void>();
		const queue = {
			shutdown: vi.fn(async () => shutdownGate.promise),
		};
		const cleanupTemp = vi.fn(async () => {
			cleanupStarted.resolve();
			return cleanupGate.promise;
		});
		const quit = vi.fn(() => quitCalled.resolve());
		const event = { preventDefault: vi.fn() };
		const handler = createBeforeQuitHandler({
			getQueue: () => queue,
			cleanupTemp,
			quit,
		});

		handler(event);
		handler(event);

		expect(event.preventDefault).toHaveBeenCalledOnce();
		expect(queue.shutdown).toHaveBeenCalledOnce();
		expect(quit).not.toHaveBeenCalled();

		shutdownGate.resolve();
		await cleanupStarted.promise;

		expect(cleanupTemp).toHaveBeenCalledOnce();
		expect(quit).not.toHaveBeenCalled();

		cleanupGate.resolve();
		await quitCalled.promise;

		expect(quit).toHaveBeenCalledOnce();
	});

	it.each([
		{
			name: "queue shutdown rejects",
			shutdown: vi.fn(async () => {
				throw new Error("shutdown failed");
			}),
			cleanupTemp: vi.fn(async () => undefined),
		},
		{
			name: "temp cleanup rejects",
			shutdown: vi.fn(async () => undefined),
			cleanupTemp: vi.fn(async () => {
				throw new Error("temp cleanup failed");
			}),
		},
	])("still quits when $name", async ({ shutdown, cleanupTemp }) => {
		const queue = { shutdown };
		const quitCalled = Promise.withResolvers<void>();
		const quit = vi.fn(() => quitCalled.resolve());
		const handler = createBeforeQuitHandler({
			getQueue: () => queue,
			cleanupTemp,
			quit,
		});

		handler({ preventDefault: vi.fn() });
		await quitCalled.promise;

		expect(queue.shutdown).toHaveBeenCalledOnce();
		expect(cleanupTemp).toHaveBeenCalledOnce();
		expect(quit).toHaveBeenCalledOnce();
	});

	it("quits cleanly on before-quit when no operation queue exists yet", async () => {
		const cleanupTemp = vi.fn(async () => undefined);
		const quitCalled = Promise.withResolvers<void>();
		const quit = vi.fn(() => quitCalled.resolve());
		const event = { preventDefault: vi.fn() };
		const handler = createBeforeQuitHandler({
			getQueue: () => undefined,
			cleanupTemp,
			quit,
		});

		handler(event);
		await quitCalled.promise;

		expect(event.preventDefault).toHaveBeenCalledOnce();
		expect(cleanupTemp).toHaveBeenCalledOnce();
		expect(quit).toHaveBeenCalledOnce();
	});
});

describe("app metadata", () => {
	it("configures Electron's native app name and About panel", () => {
		const app = {
			setName: vi.fn<App["setName"]>(),
			setAboutPanelOptions: vi.fn<App["setAboutPanelOptions"]>(),
		};

		configureAppMetadata(app);

		expect(app.setName).toHaveBeenCalledWith(APP_NAME);
		expect(app.setAboutPanelOptions).toHaveBeenCalledWith({
			applicationName: APP_NAME,
			applicationVersion: APP_VERSION,
		});
	});
});

function makeLogger(crashPath: string): Logger {
	return {
		crash: vi.fn(async () => crashPath),
		warn: vi.fn(async () => undefined),
	} as unknown as Logger;
}

function makeProcess(): CrashProcessLike & {
	emit: (event: CrashEvent, error: unknown) => void;
} {
	const listeners = new Map<CrashEvent, (error: unknown) => void>();
	return {
		on(event, listener): void {
			listeners.set(event, listener);
		},
		emit(event, error): void {
			listeners.get(event)?.(error);
		},
	};
}

async function nextTick(): Promise<void> {
	await new Promise<void>((resolve) => setImmediate(resolve));
}

const CRASH_TITLE = "Bucky crashed";
const CRASH_LOG_FAILED = "Bucky caught an unrecoverable error, but writing the local crash log failed.";

function makeFailingLogger(crashError: Error, warnError?: Error): Logger {
	return {
		crash: vi.fn(async () => {
			throw crashError;
		}),
		warn: vi.fn(async () => {
			if (warnError) {
				throw warnError;
			}
			return undefined;
		}),
	} as unknown as Logger;
}

function makeThrowingDialog(): ErrorDialogLike {
	return {
		showErrorBox: vi.fn(() => {
			throw new Error("dialog unavailable");
		}),
	};
}

async function reportCrash(input: {
	logger: Logger;
	dialog: ErrorDialogLike;
	event?: CrashEvent;
	reason?: unknown;
}): Promise<unknown[]> {
	const fakeProcess = makeProcess();
	const unhandled: unknown[] = [];
	const onUnhandled = (reason: unknown): void => {
		unhandled.push(reason);
	};

	process.on("unhandledRejection", onUnhandled);
	try {
		installCrashHandlers({ process: fakeProcess, logger: input.logger, dialog: input.dialog });
		fakeProcess.emit(input.event ?? "uncaughtException", input.reason ?? new Error("boom"));
		await nextTick();
		await nextTick();
	} finally {
		process.off("unhandledRejection", onUnhandled);
	}

	return unhandled;
}

describe("crash handling", () => {
	it("writes a redacted crash log and shows a friendly dialog for uncaught exceptions", async () => {
		const logger = makeLogger("/tmp/bucky-crash.log");
		const dialog = { showErrorBox: vi.fn() };

		await reportCrash({
			logger,
			dialog,
			reason: new Error("secretAccessKey = SHOULD_NOT_APPEAR"),
		});

		expect(logger.crash).toHaveBeenCalledWith(expect.any(Error));
		expect(dialog.showErrorBox).toHaveBeenCalledWith(
			CRASH_TITLE,
			"A local redacted crash log was written to /tmp/bucky-crash.log.",
		);
	});

	it("treats unhandled rejections as crash reports", async () => {
		const logger = makeLogger("/tmp/bucky-rejection.log");
		const dialog = { showErrorBox: vi.fn() };

		await reportCrash({
			logger,
			dialog,
			event: "unhandledRejection",
			reason: { headers: { Authorization: "Bearer SHOULD_NOT_APPEAR" } },
		});

		expect(logger.crash).toHaveBeenCalledWith({
			headers: { Authorization: "Bearer SHOULD_NOT_APPEAR" },
		});
		expect(logger.warn).not.toHaveBeenCalled();
		expect(dialog.showErrorBox).toHaveBeenCalledWith(
			CRASH_TITLE,
			"A local redacted crash log was written to /tmp/bucky-rejection.log.",
		);
	});

	it("warns and still shows a friendly dialog when crash log writing fails", async () => {
		const crashError = new Error("disk full");
		const logger = makeFailingLogger(crashError);
		const dialog = { showErrorBox: vi.fn() };

		await reportCrash({ logger, dialog });

		expect(logger.warn).toHaveBeenCalledWith("Failed to write crash log", crashError);
		expect(dialog.showErrorBox).toHaveBeenCalledWith(CRASH_TITLE, CRASH_LOG_FAILED);
	});

	it("keeps the fallback crash dialog when the warning write also fails", async () => {
		const crashError = new Error("disk full");
		const logger = makeFailingLogger(crashError, new Error("log directory missing"));
		const dialog = { showErrorBox: vi.fn() };

		const unhandled = await reportCrash({ logger, dialog });

		expect(logger.warn).toHaveBeenCalledWith("Failed to write crash log", crashError);
		expect(dialog.showErrorBox).toHaveBeenCalledWith(CRASH_TITLE, CRASH_LOG_FAILED);
		expect(unhandled).toEqual([]);
	});

	it("does not treat successful crash-log dialog failures as crash-log failures", async () => {
		const logger = makeLogger("/tmp/bucky-crash.log");
		const dialog = makeThrowingDialog();

		const unhandled = await reportCrash({ logger, dialog });

		expect(logger.crash).toHaveBeenCalledWith(expect.any(Error));
		expect(logger.warn).not.toHaveBeenCalled();
		expect(dialog.showErrorBox).toHaveBeenCalledWith(
			CRASH_TITLE,
			"A local redacted crash log was written to /tmp/bucky-crash.log.",
		);
		expect(unhandled).toEqual([]);
	});

	it("does not create an unhandled rejection when the fallback crash dialog fails", async () => {
		const crashError = new Error("disk full");
		const logger = makeFailingLogger(crashError);
		const dialog = makeThrowingDialog();

		const unhandled = await reportCrash({ logger, dialog });

		expect(logger.warn).toHaveBeenCalledWith("Failed to write crash log", crashError);
		expect(dialog.showErrorBox).toHaveBeenCalledWith(CRASH_TITLE, CRASH_LOG_FAILED);
		expect(unhandled).toEqual([]);
	});
});
