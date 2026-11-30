import {
	chmod,
	mkdir,
	mkdtemp,
	readFile,
	readdir,
	realpath,
	rename,
	rm,
	stat,
	symlink,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { Readable } from "node:stream";
import { GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OperationQueue } from "./operationQueue.js";
import {
	bundling,
	connectionId,
	makeAdapter,
	makePartialRegistry,
	makeQueue,
	waitForReport,
} from "./operationQueueTestUtils.js";

let fixture: string;
let root: string;
let outside: string;
let acceptedParent: string;
let movedParent: string;

beforeEach(async () => {
	fixture = await realpath(await mkdtemp(join(tmpdir(), "bucky-directory-transfer-")));
	root = join(fixture, "selected");
	outside = join(fixture, "outside");
	acceptedParent = join(root, "folder");
	movedParent = join(fixture, "original-folder");
	await mkdir(acceptedParent, { recursive: true });
	await mkdir(outside);
	await chmod(outside, 0o750);
	await writeFile(join(outside, "file.txt"), "outside final file");
	await chmod(join(outside, "file.txt"), 0o640);
});

afterEach(async () => {
	await rm(fixture, { force: true, recursive: true });
});

async function replaceParentWithOutsideSymlink(): Promise<void> {
	await rename(acceptedParent, movedParent);
	await symlink(outside, acceptedParent, "dir");
}

async function outsideSnapshot() {
	const directory = await stat(outside);
	const entries = await Promise.all(
		(await readdir(outside)).sort().map(async (name) => {
			const path = join(outside, name);
			const entry = await stat(path);
			return {
				name,
				mode: entry.mode,
				ino: entry.ino,
				content: await readFile(path, "utf8"),
			};
		}),
	);
	return { mode: directory.mode, ino: directory.ino, entries };
}

function trackedPartialRegistry() {
	const registry = makePartialRegistry();
	let partPath: string | undefined;
	vi.mocked(registry.register).mockImplementation(async (file) => {
		partPath = file.path;
	});
	return {
		registry,
		partPath(): string {
			if (!partPath) {
				throw new Error("Expected staging allocation before the object GET.");
			}
			return partPath;
		},
	};
}

/** Downloads one key into `destination`, keeping its bucket path, and waits for the operation to settle. */
async function download(
	queue: OperationQueue,
	key: string,
	destination = root,
): Promise<OperationQueue["transfers"][number]> {
	const report = await queue.startDownload({
		connectionId,
		bucket: "bucket",
		keys: [key],
		prefixes: [],
		destination,
		pathLayout: "bucket",
		conflictPolicy: "overwrite",
	});
	await waitForReport(queue, report.id);
	return queue.transfers[0]!;
}

function queueSending(send: unknown, partialRegistry = makePartialRegistry()): OperationQueue {
	return makeQueue(makeAdapter(bundling(send)), { partialRegistry });
}

async function createOutsidePartSentinel(partPath: string): Promise<void> {
	const path = join(outside, basename(partPath));
	await writeFile(path, "other");
	await chmod(path, 0o604);
}

describe("directory download traversal during transfers", () => {
	it("rejects an ancestor replaced during HEAD before requesting a body or creating descendants", async () => {
		const originalOutside = await outsideSnapshot();
		const send = vi.fn<(command: unknown) => Promise<unknown>>(async (command) => {
			if (command instanceof HeadObjectCommand) {
				await replaceParentWithOutsideSymlink();
				return { ContentLength: 5 };
			}
			throw new Error("Object body must not be requested through a replaced ancestor.");
		});
		const registry = makePartialRegistry();

		const transfer = await download(queueSending(send, registry), "folder/new/child/file.txt");

		expect(transfer.status).toBe("failed");
		expect(transfer.message).toMatch(/directory.*unsafe|directory.*changed/i);
		expect(send).toHaveBeenCalledExactlyOnceWith(expect.any(HeadObjectCommand), expect.anything());
		expect(registry.register).not.toHaveBeenCalled();
		expect(await outsideSnapshot()).toEqual(originalOutside);
		expect(await readdir(movedParent)).toEqual([]);
	});

	it("rejects an ancestor replaced while GET is pending before reading the returned body", async () => {
		const staging = trackedPartialRegistry();
		const readBody = vi.fn<() => void>();
		const body = new Readable({
			read() {
				readBody();
				this.push("hello");
				this.push(null);
			},
		});
		let originalOutside: Awaited<ReturnType<typeof outsideSnapshot>> | undefined;
		const send = vi.fn<(command: unknown) => Promise<unknown>>(async (command) => {
			if (command instanceof HeadObjectCommand) {
				return { ContentLength: 5 };
			}
			if (command instanceof GetObjectCommand) {
				await createOutsidePartSentinel(staging.partPath());
				originalOutside = await outsideSnapshot();
				await replaceParentWithOutsideSymlink();
				return { Body: body };
			}
			throw new Error("Unexpected provider command.");
		});

		const transfer = await download(queueSending(send, staging.registry), "folder/file.txt");

		expect(transfer.status).toBe("failed");
		expect(transfer.message).toMatch(/directory.*unsafe|directory.*changed/i);
		expect(readBody).not.toHaveBeenCalled();
		expect(body.destroyed).toBe(true);
		expect(transfer.bytesDone).toBe(0);
		expect(originalOutside).toBeDefined();
		expect(await outsideSnapshot()).toEqual(originalOutside);
		expect(staging.registry.unregister).not.toHaveBeenCalled();
	});

	it.each(["complete", "cancel"] as const)(
		"keeps outside final and staging files unchanged when an ancestor is replaced before body %s",
		async (ending) => {
			const staging = trackedPartialRegistry();
			let originalOutside: Awaited<ReturnType<typeof outsideSnapshot>> | undefined;
			const send = vi.fn<(command: unknown) => Promise<unknown>>(async (command) => {
				if (command instanceof HeadObjectCommand) {
					return { ContentLength: 5 };
				}
				if (command instanceof GetObjectCommand) {
					await createOutsidePartSentinel(staging.partPath());
					originalOutside = await outsideSnapshot();
					return {
						Body: (async function* () {
							yield "hello";
							// Wait for the actual write, then replace the parent before EOF.
							await vi.waitFor(async () => {
								if ((await readFile(staging.partPath(), "utf8")) !== "hello") {
									throw new Error("Partial file has not received the first chunk yet.");
								}
							});
							await replaceParentWithOutsideSymlink();
							if (ending === "cancel") {
								queue.cancelTransfer(queue.transfers[0]!.id);
							}
						})(),
					};
				}
				throw new Error("Unexpected provider command.");
			});
			const queue = queueSending(send, staging.registry);

			const transfer = await download(queue, "folder/file.txt");

			expect(transfer.status).toBe(ending === "cancel" ? "canceled" : "failed");
			expect(transfer.message).toMatch(ending === "complete" ? /directory.*unsafe|directory.*changed/i : /canceled/i);
			expect(originalOutside).toBeDefined();
			expect(await outsideSnapshot()).toEqual(originalOutside);
			expect(await readFile(join(movedParent, basename(staging.partPath())), "utf8")).toBe("hello");
			expect(staging.registry.unregister).not.toHaveBeenCalled();
		},
	);

	it("keeps the selected root symlink pinned to its original directory across a retry", async () => {
		const selectedLink = join(fixture, "selected-link");
		await symlink(root, selectedLink, "dir");
		let failFirstHead = true;
		const send = vi.fn<(command: unknown) => Promise<unknown>>(async (command) => {
			if (command instanceof HeadObjectCommand) {
				if (failFirstHead) {
					failFirstHead = false;
					throw new Error("Temporary provider failure.");
				}
				return { ContentLength: 5 };
			}
			if (command instanceof GetObjectCommand) {
				return { Body: "hello" };
			}
			throw new Error("Unexpected provider command.");
		});
		const queue = queueSending(send);
		const originalOutside = await outsideSnapshot();

		const transfer = await download(queue, "file.txt", selectedLink);
		expect(transfer.status).toBe("failed");
		await rm(selectedLink);
		await symlink(outside, selectedLink, "dir");
		await waitForReport(queue, (await queue.retryTransfer(transfer.id)).id);

		expect(transfer.status).toBe("succeeded");
		expect(transfer.attempts).toBe(2);
		expect(transfer.destination).toBe(join(root, "file.txt"));
		expect(await readFile(join(root, "file.txt"), "utf8")).toBe("hello");
		expect(await outsideSnapshot()).toEqual(originalOutside);
	});
});
