import type { ChildProcess, SpawnOptions } from "node:child_process";
import { EventEmitter } from "node:events";
import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, vi } from "vitest";
import { dbusMock } from "./platformTestHarnessDbus.js";

const electronMock = vi.hoisted(() => ({
	showItemInFolder: vi.fn<(path: string) => void>(),
	openPath: vi.fn<(path: string) => Promise<string>>(async () => ""),
	showOpenDialog: vi.fn<(options: unknown) => Promise<{ canceled: boolean; filePaths: string[] }>>(),
	showSaveDialog: vi.fn<(options: unknown) => Promise<{ canceled: boolean; filePath?: string }>>(),
}));

const fsMock = vi.hoisted(() => ({
	closeFailPaths: new Set<string>(),
	directoryPaths: new Set<string>(),
	lstatFailPaths: new Set<string>(),
	statFailPaths: new Set<string>(),
	stat: vi.fn<(path: unknown) => Promise<{ isDirectory: () => boolean }>>(),
}));

fsMock.stat.mockImplementation(async (path) => {
	if (fsMock.statFailPaths.has(String(path))) {
		throw new Error("filesystem inspection failed");
	}
	return {
		isDirectory: () => fsMock.directoryPaths.has(String(path)),
	};
});

const childProcessMock = vi.hoisted(() => ({
	errorNextPortalCallSpawn: false,
	throwNextPortalCallSpawn: false,
}));

vi.mock("node:fs/promises", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:fs/promises")>();
	return {
		...actual,
		lstat: vi.fn<(path: Parameters<typeof actual.lstat>[0]) => ReturnType<typeof actual.lstat>>(async (path) => {
			if (fsMock.lstatFailPaths.has(String(path))) {
				throw Object.assign(new Error("filesystem inspection denied"), { code: "EACCES" });
			}
			return actual.lstat(path);
		}) as typeof actual.lstat,
		stat: fsMock.stat as unknown as typeof actual.stat,
		open: vi.fn<typeof actual.open>(async (...args: Parameters<typeof actual.open>) => {
			const handle = await actual.open(...args);
			const [path] = args;
			if (typeof path !== "string" || !fsMock.closeFailPaths.has(path)) {
				return handle;
			}
			return new Proxy(handle, {
				get(target, property, receiver) {
					if (property === "close") {
						return async () => {
							await target.close();
							throw new Error("portal file close failed");
						};
					}
					const value = Reflect.get(target, property, receiver);
					return typeof value === "function" ? value.bind(target) : value;
				},
			});
		}),
	};
});

vi.mock("node:child_process", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:child_process")>();
	type SpawnMock = (command: string, args?: readonly string[], options?: SpawnOptions) => ChildProcess;
	return {
		...actual,
		spawn: vi.fn<SpawnMock>((command, args = [], options) => {
			if (command === "gdbus" && Array.isArray(args) && args[0] === "call") {
				if (childProcessMock.errorNextPortalCallSpawn) {
					childProcessMock.errorNextPortalCallSpawn = false;
					const child = new EventEmitter() as ChildProcess;
					queueMicrotask(() => {
						child.emit("error", new Error("Portal OpenURI child error"));
					});
					return child;
				}
				if (!childProcessMock.throwNextPortalCallSpawn) {
					return options ? actual.spawn(command, args, options) : actual.spawn(command, args);
				}
				childProcessMock.throwNextPortalCallSpawn = false;
				throw new Error("Portal OpenURI spawn failed synchronously");
			}
			return options ? actual.spawn(command, args, options) : actual.spawn(command, args);
		}),
	};
});

vi.mock("./platformCommands.js", async (importOriginal) => {
	const actual = await importOriginal<typeof import("./platformCommands.js")>();
	return {
		...actual,
		runCommandOutput: vi.fn<typeof actual.runCommandOutput>((command, args, timeoutMs) =>
			actual.runCommandOutput(command, args, timeoutMs ?? 5000),
		),
	};
});

vi.mock("electron", () => ({
	shell: {
		showItemInFolder: electronMock.showItemInFolder,
		openPath: electronMock.openPath,
	},
	dialog: {
		showOpenDialog: electronMock.showOpenDialog,
		showSaveDialog: electronMock.showSaveDialog,
	},
}));

export { childProcessMock, electronMock, fsMock };

vi.mock("dbus-next", () => ({
	Variant: dbusMock.Variant,
	default: {
		sessionBus: dbusMock.sessionBus,
		Variant: dbusMock.Variant,
	},
	sessionBus: dbusMock.sessionBus,
}));

export function portalCallOptions(index: number): Record<string, { signature: string; value: unknown }> {
	return dbusMock.calls[index]?.args[2] as Record<string, { signature: string; value: unknown }>;
}

export function expectPortalBytePath(option: { signature: string; value: unknown } | undefined, path: string): void {
	expect(option).toMatchObject({ signature: "ay" });
	const value = option?.value;
	expect(Buffer.isBuffer(value)).toBe(true);
	expect((value as Buffer).toString("utf8")).toBe(`${path}\0`);
}

export function portalIntrospectionScript(): string {
	return [
		"#!/bin/sh",
		"printf '%s\\n' 'interface org.freedesktop.portal.FileChooser {' 'interface org.freedesktop.portal.OpenURI {'",
		"exit 0",
		"",
	].join("\n");
}

export function portalOpenUriScript(): string {
	return [
		"#!/bin/sh",
		'if [ "$1" = "introspect" ]; then',
		"  printf '%s\\n' 'interface org.freedesktop.portal.FileChooser {' 'interface org.freedesktop.portal.OpenURI {'",
		"  exit 0",
		"fi",
		"method=''",
		"previous=''",
		'for argument in "$@"; do',
		'  if [ "$previous" = "--method" ]; then method="$argument"; fi',
		'  previous="$argument"',
		"done",
		"bytes=$(/usr/bin/wc -c <&3 | /usr/bin/tr -d '[:space:]')",
		'printf \'%s bytes=%s args=%s\\n\' "$method" "$bytes" "$*" >> "$BUCKY_PLATFORM_LOG"',
		"printf '%s\\n' \"('/org/freedesktop/portal/desktop/request/test/1',)\"",
		"exit 0",
		"",
	].join("\n");
}

export function failingPortalOpenUriScript(): string {
	return [
		"#!/bin/sh",
		'if [ "$1" = "introspect" ]; then',
		"  printf '%s\\n' 'interface org.freedesktop.portal.FileChooser {' 'interface org.freedesktop.portal.OpenURI {'",
		"  exit 0",
		"fi",
		"exit 1",
		"",
	].join("\n");
}

export function disappearingPortalOpenUriScript(): string {
	return [
		"#!/bin/sh",
		'if [ "$1" = "introspect" ]; then',
		"  printf '%s\\n' 'interface org.freedesktop.portal.FileChooser {' 'interface org.freedesktop.portal.OpenURI {'",
		'  rm "$0"',
		"  exit 0",
		"fi",
		"exit 1",
		"",
	].join("\n");
}

export async function withCommands(commands: string[], callback: () => Promise<void>): Promise<void> {
	await withCommandScripts(Object.fromEntries(commands.map((command) => [command, "#!/bin/sh\nexit 0\n"])), async () =>
		callback(),
	);
}

export async function withCommandScripts(
	commands: Record<string, string>,
	callback: (root: string) => Promise<void>,
): Promise<void> {
	const root = await mkdtemp(join(tmpdir(), "bucky-platform-"));
	process.env.PATH = root;
	try {
		for (const [command, script] of Object.entries(commands)) {
			const executable = join(root, command);
			await writeFile(executable, script);
			await chmod(executable, 0o755);
		}
		await callback(root);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
}
