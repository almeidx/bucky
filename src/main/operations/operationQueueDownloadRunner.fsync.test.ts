import type * as fsPromises from "node:fs/promises";
import { mkdtemp, readFile, realpath, rm, type FileHandle } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bundling, connectionId, makeAdapter, makeQueue, waitForReport } from "./operationQueueTestUtils.js";

// Directory fsync cannot be made to fail on a real filesystem, so the read-only directory open is intercepted.
const directoryOpen = vi.hoisted(() => ({
	intercept: undefined as ((path: string, open: () => Promise<FileHandle>) => Promise<FileHandle>) | undefined,
}));

vi.mock("node:fs/promises", async (importOriginal) => {
	const actual = await importOriginal<typeof fsPromises>();
	const open = ((path: string, flags?: string | number, mode?: number) => {
		const openActual = () => actual.open(path, flags, mode);
		return flags === "r" && directoryOpen.intercept ? directoryOpen.intercept(path, openActual) : openActual();
	}) as typeof fsPromises.open;
	return { ...actual, open };
});

describe("download durability is best-effort", () => {
	let root: string;

	beforeEach(async () => {
		root = await realpath(await mkdtemp(join(tmpdir(), "bucky-download-fsync-")));
	});

	afterEach(async () => {
		directoryOpen.intercept = undefined;
		await rm(root, { force: true, recursive: true });
	});

	it.each([
		{
			name: "the destination directory cannot be opened",
			failing: async () => {
				throw new Error("directory open failed");
			},
		},
		{
			name: "the destination directory sync fails",
			failing: async (open: () => Promise<FileHandle>) => {
				const handle = await open();
				handle.sync = async () => {
					throw new Error("directory sync failed");
				};
				return handle;
			},
		},
		{
			name: "the destination directory handle close fails",
			failing: async (open: () => Promise<FileHandle>) => {
				const handle = await open();
				const close = handle.close.bind(handle);
				handle.close = async () => {
					await close();
					throw new Error("directory close failed");
				};
				return handle;
			},
		},
	])("completes the download when $name", async ({ failing }) => {
		const opened: string[] = [];
		directoryOpen.intercept = async (path, open) => {
			if (path !== root) return open();
			opened.push(path);
			return failing(open);
		};
		const send = async (command: { constructor: { name: string } }) =>
			command.constructor.name === "HeadObjectCommand" ? { ContentLength: 5 } : { Body: Readable.from(["hello"]) };
		const queue = makeQueue(makeAdapter(bundling(send)));

		const report = await queue.startDownload({
			connectionId,
			bucket: "bucket",
			keys: ["file.txt"],
			prefixes: [],
			destination: root,
			conflictPolicy: "overwrite",
		});
		await waitForReport(queue, report.id);

		expect(opened).toEqual([root]);
		expect(queue.transfers[0]).toEqual(expect.objectContaining({ status: "succeeded", message: "Download complete." }));
		expect(await readFile(join(root, "file.txt"), "utf8")).toBe("hello");
	});
});
