import type { App } from "electron";
import { APP_NAME, APP_VERSION } from "../../shared/constants.js";
import { warnBestEffort, type Logger } from "../logging/logger.js";

type MetadataApp = Pick<App, "setAboutPanelOptions" | "setName">;

export function configureAppMetadata(app: MetadataApp): void {
	app.setName(APP_NAME);
	app.setAboutPanelOptions({
		applicationName: APP_NAME,
		applicationVersion: APP_VERSION,
	});
}

interface MainWindowLike {
	isMinimized: () => boolean;
	isVisible?: () => boolean;
	restore: () => void;
	show?: () => void;
	focus: () => void;
}

interface SingleInstanceAppLike {
	requestSingleInstanceLock: () => boolean;
	quit: () => void;
	on: (event: "second-instance", listener: () => void) => void;
}

interface ShutdownQueueLike {
	shutdown: () => Promise<void>;
}

interface BeforeQuitEventLike {
	preventDefault: () => void;
}

export function installSingleInstanceGuard(input: {
	app: SingleInstanceAppLike;
	getMainWindow: () => MainWindowLike | undefined;
	boot: () => Promise<void> | void;
}): boolean {
	const hasSingleInstanceLock = input.app.requestSingleInstanceLock();
	if (!hasSingleInstanceLock) {
		input.app.quit();
		return false;
	}
	input.app.on("second-instance", () => {
		const mainWindow = input.getMainWindow();
		if (!mainWindow) {
			return;
		}
		if (mainWindow.isMinimized()) {
			mainWindow.restore();
		} else if (mainWindow.isVisible?.() === false) {
			mainWindow.show?.();
		}
		mainWindow.focus();
	});
	void input.boot();
	return true;
}

interface BootFailureDialogLike {
	showErrorBox: (title: string, content: string) => void;
}

export function createGuardedBoot(input: {
	boot: () => Promise<void>;
	dialog: BootFailureDialogLike;
	quit: () => void;
}): {
	run: () => Promise<void>;
	hasCompleted: () => boolean;
} {
	let inFlight: Promise<void> | undefined;
	let completed = false;
	return {
		run: async () => {
			if (completed) {
				return;
			}
			if (!inFlight) {
				inFlight = Promise.resolve()
					.then(() => input.boot())
					.then(
						() => {
							completed = true;
						},
						(error) => {
							inFlight = undefined;
							try {
								input.dialog.showErrorBox(
									"Bucky failed to start",
									error instanceof Error ? error.message : String(error),
								);
							} finally {
								input.quit();
							}
						},
					);
			}
			return inFlight;
		},
		hasCompleted: () => completed,
	};
}

export function createBeforeQuitHandler(input: {
	getQueue: () => ShutdownQueueLike | undefined;
	cleanupTemp?: () => Promise<void>;
	quit: () => void;
}): (event: BeforeQuitEventLike) => void {
	let quitting = false;
	return (event) => {
		if (quitting) {
			return;
		}
		quitting = true;
		event.preventDefault();
		void (async () => {
			try {
				await input.getQueue()?.shutdown();
			} catch {
				// Best-effort cleanup must not block a user-requested quit.
			}
			try {
				await input.cleanupTemp?.();
			} catch {
				// Startup also sweeps temp data, so a normal-exit failure is recoverable.
			}
		})().finally(() => input.quit());
	};
}

export type CrashEvent = "uncaughtException" | "unhandledRejection";

export interface CrashProcessLike {
	on: (event: CrashEvent, listener: (error: unknown) => void) => void;
}

export interface CrashDialogLike {
	showErrorBox: (title: string, content: string) => void;
}

export function installCrashHandlers(input: {
	process: CrashProcessLike;
	logger: Logger;
	dialog: CrashDialogLike;
}): void {
	const reportCrash = (error: unknown): void => {
		void input.logger
			.crash(error)
			.then((path) => {
				showCrashDialog(input.dialog, "Bucky crashed", `A local redacted crash log was written to ${path}.`);
			})
			.catch((crashError) => {
				warnBestEffort(input.logger, "Failed to write crash log", crashError);
				showCrashDialog(
					input.dialog,
					"Bucky crashed",
					"Bucky caught an unrecoverable error, but writing the local crash log failed.",
				);
			});
	};

	input.process.on("uncaughtException", reportCrash);
	input.process.on("unhandledRejection", reportCrash);
}

function showCrashDialog(dialog: CrashDialogLike, title: string, content: string): void {
	try {
		dialog.showErrorBox(title, content);
	} catch {
		// A crash dialog failure must not recurse into crash handling.
	}
}
