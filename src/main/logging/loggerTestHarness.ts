import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import type { AppPaths } from "../app/paths.js";
import { tempAppPaths } from "../storage/tempAppPathsTestHarness.js";

export async function withLoggerPaths(
	run: (context: { root: string; paths: AppPaths }) => Promise<void>,
): Promise<void> {
	const context = await tempAppPaths("bucky-logger-");
	try {
		await run(context);
	} finally {
		await rm(context.root, { recursive: true, force: true });
	}
}

export async function withUnhandledRejections(run: (unhandled: unknown[]) => Promise<void>): Promise<void> {
	const unhandled: unknown[] = [];
	const onUnhandled = (reason: unknown): void => {
		unhandled.push(reason);
	};
	process.on("unhandledRejection", onUnhandled);
	try {
		await run(unhandled);
	} finally {
		process.off("unhandledRejection", onUnhandled);
	}
}

export async function expectLogToContain(root: string, text: string): Promise<void> {
	while (true) {
		try {
			if ((await readFile(join(root, "bucky.log"), "utf8")).includes(text)) {
				return;
			}
		} catch {
			// The diagnostic write is intentionally fire-and-forget.
		}
		await nextTick();
	}
}

export async function nextTick(): Promise<void> {
	await new Promise<void>((resolve) => setImmediate(resolve));
}
