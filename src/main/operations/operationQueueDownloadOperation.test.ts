/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdtemp, realpath, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_CONNECTION_CONCURRENCY } from "../../shared/constants.js";
import type { ConnectionId } from "../../shared/types.js";
import type { Logger } from "../logging/logger.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import { OperationQueue } from "./operationQueue.js";
import { hangingReadable } from "./operationQueueDownloadTestHarness.js";
import { connectionId, makeAdapter, makeLogger, waitForCondition, waitForReport } from "./operationQueueTestUtils.js";

const MD5_HELLO = '"5d41402abc4b2a76b9719d911017c592"';

const roots: string[] = [];

afterEach(async () => {
	for (const root of roots.splice(0)) {
		await rm(root, { recursive: true, force: true });
	}
});

async function makeRoot(): Promise<string> {
	const root = await realpath(await mkdtemp(join(tmpdir(), "bucky-download-operation-")));
	roots.push(root);
	return root;
}

function bundling(send: unknown): Partial<S3Adapter> {
	return {
		bundle: vi.fn(async () => ({
			client: { send },
			connection: {},
			secret: {},
		})) as unknown as S3Adapter["bundle"],
	};
}

function helloSend(): ReturnType<typeof vi.fn> {
	return vi
		.fn()
		.mockResolvedValueOnce({ ContentLength: 5, ETag: MD5_HELLO })
		.mockResolvedValueOnce({ Body: Readable.from(["hello"]) });
}

async function nextTick(): Promise<void> {
	await new Promise<void>((resolve) => setImmediate(resolve));
}

describe("operationQueue download operation", () => {
	it("bounds recursive discovery and queued work while downloads are blocked", async () => {
		const root = await makeRoot();
		const held = Promise.withResolvers<void>();
		let discovered = 0;
		let listingClosed = false;
		const send = vi.fn(async () => {
			await held.promise;
			throw new Error("Canceled blocked download");
		});
		const adapter = makeAdapter({
			...bundling(send),
			listObjectsRecursive: vi.fn(async function* () {
				try {
					for (let index = 0; index < 2_000; index += 1) {
						discovered += 1;
						yield { key: `prefix/${index}.txt` };
					}
				} finally {
					listingClosed = true;
				}
			}),
		});
		const queue = new OperationQueue(adapter, makeLogger());
		const report = await queue.startDownload({
			connectionId,
			bucket: "bucket",
			keys: [],
			prefixes: ["prefix/"],
			destination: root,
			conflictPolicy: "overwrite",
		});
		try {
			await waitForCondition(() => send.mock.calls.length === DEFAULT_CONNECTION_CONCURRENCY);
			await nextTick();
			expect(discovered).toBeLessThanOrEqual(DEFAULT_CONNECTION_CONCURRENCY * 2);
			expect(queue.transfers).toHaveLength(DEFAULT_CONNECTION_CONCURRENCY * 2);
		} finally {
			queue.cancelOperation(report.id);
			held.resolve();
			await waitForReport(queue, report.id);
		}
		expect(listingClosed).toBe(true);
		expect(discovered).toBe(DEFAULT_CONNECTION_CONCURRENCY * 2);
		expect(queue.reports.find((item) => item.id === report.id)?.canceled).toBe(discovered);
	});

	it("normalizes download requests before recursive listing", async () => {
		const root = await makeRoot();
		const adapter = makeAdapter({
			listObjectsRecursive: vi.fn(async function* () {}),
		});
		const queue = new OperationQueue(adapter, makeLogger());

		const report = await queue.startDownload({
			connectionId: " conn ",
			bucket: " bucket ",
			keys: [],
			prefixes: [" prefix/ "],
			destination: root,
			destinationKind: "directory",
			conflictPolicy: "overwrite",
		});

		await waitForReport(queue, report.id);

		expect(adapter.listObjectsRecursive).toHaveBeenCalledWith(
			"conn",
			"bucket",
			" prefix/ ",
			expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
		);
	});

	it("rejects malformed download requests before reports or provider calls", async () => {
		const adapter = makeAdapter();
		const queue = new OperationQueue(adapter, makeLogger());

		await expect(queue.startDownload(undefined)).rejects.toThrow("Download input must be an object");

		expect(queue.reports).toHaveLength(0);
		expect(adapter.listObjectsRecursive).not.toHaveBeenCalled();
		expect(adapter.deleteObjects).not.toHaveBeenCalled();
	});

	it("preserves selected prefix directories during recursive downloads", async () => {
		const root = await makeRoot();
		const adapter = makeAdapter({
			...bundling(helloSend()),
			listObjectsRecursive: vi.fn(async function* () {
				yield { key: "configs/nested/hello.txt" };
			}),
		});
		const queue = new OperationQueue(adapter, makeLogger());

		const report = await queue.startDownload({
			connectionId,
			bucket: "bucket",
			keys: [],
			prefixes: ["configs/"],
			destination: root,
			conflictPolicy: "overwrite",
		});

		await waitForReport(queue, report.id);

		expect(await readFile(join(root, "configs", "nested", "hello.txt"), "utf8")).toBe("hello");
		expect(queue.transfers[0]).toEqual(
			expect.objectContaining({
				destination: join(root, "configs", "nested", "hello.txt"),
				status: "succeeded",
			}),
		);
	});

	it("drops the parent path of a single nested object", async () => {
		const root = await makeRoot();
		const adapter = makeAdapter(bundling(helloSend()));
		const queue = new OperationQueue(adapter, makeLogger());

		const report = await queue.startDownload({
			connectionId,
			bucket: "bucket",
			keys: ["configs/nested/hello.txt"],
			prefixes: [],
			destination: root,
			conflictPolicy: "overwrite",
		});

		await waitForReport(queue, report.id);

		expect(await readFile(join(root, "hello.txt"), "utf8")).toBe("hello");
		expect(queue.transfers[0]).toEqual(
			expect.objectContaining({ destination: join(root, "hello.txt"), status: "succeeded" }),
		);
	});

	it("keeps a nested prefix folder while dropping its ancestors", async () => {
		const root = await makeRoot();
		const adapter = makeAdapter({
			...bundling(helloSend()),
			listObjectsRecursive: vi.fn(async function* () {
				yield { key: "backups/configs/nested/hello.txt" };
			}),
		});
		const queue = new OperationQueue(adapter, makeLogger());

		const report = await queue.startDownload({
			connectionId,
			bucket: "bucket",
			keys: [],
			prefixes: ["backups/configs/"],
			destination: root,
			conflictPolicy: "overwrite",
		});

		await waitForReport(queue, report.id);

		expect(await readFile(join(root, "configs", "nested", "hello.txt"), "utf8")).toBe("hello");
		await expect(readFile(join(root, "backups"), "utf8")).rejects.toThrow("ENOENT");
	});

	it("recreates the full bucket path when the request asks for the bucket layout", async () => {
		const root = await makeRoot();
		const adapter = makeAdapter({
			...bundling(helloSend()),
			listObjectsRecursive: vi.fn(async function* () {
				yield { key: "backups/configs/nested/hello.txt" };
			}),
		});
		const queue = new OperationQueue(adapter, makeLogger());

		const report = await queue.startDownload({
			connectionId,
			bucket: "bucket",
			keys: [],
			prefixes: ["backups/configs/"],
			destination: root,
			pathLayout: "bucket",
			conflictPolicy: "overwrite",
		});

		await waitForReport(queue, report.id);

		expect(await readFile(join(root, "backups", "configs", "nested", "hello.txt"), "utf8")).toBe("hello");
	});

	it("skips recursive download rows outside the requested prefix", async () => {
		const root = await makeRoot();
		const send = helloSend();
		const adapter = makeAdapter({
			...bundling(send),
			listObjectsRecursive: vi.fn(async function* () {
				yield { key: "other/stray.txt" };
				yield { key: "configs/nested/hello.txt" };
			}),
		});
		const queue = new OperationQueue(adapter, makeLogger());

		const report = await queue.startDownload({
			connectionId,
			bucket: "bucket",
			keys: [],
			prefixes: ["configs/"],
			destination: root,
			conflictPolicy: "overwrite",
		});

		await waitForReport(queue, report.id);

		expect(send).toHaveBeenCalledTimes(2);
		expect(await readFile(join(root, "configs", "nested", "hello.txt"), "utf8")).toBe("hello");
		await expect(readFile(join(root, "other", "stray.txt"), "utf8")).rejects.toThrow("ENOENT");
		expect(queue.reports.find((item) => item.id === report.id)).toEqual(
			expect.objectContaining({
				status: "succeeded",
				succeeded: 1,
				failed: 0,
				canceled: 0,
				details: expect.arrayContaining([
					expect.objectContaining({
						key: "other/stray.txt",
						status: "skipped",
						message: "Skipped object outside requested prefix.",
					}),
					expect.objectContaining({
						key: "configs/nested/hello.txt",
						status: "succeeded",
					}),
				]),
			}),
		);
	});

	it.each([
		{
			name: "fails downloads without a destination",
			request: {
				connectionId,
				bucket: "bucket",
				keys: ["file.txt"],
				prefixes: [],
				conflictPolicy: "overwrite",
			},
			summary: "No download destination selected.",
		},
		{
			name: "fails downloads with a blank destination",
			request: {
				connectionId,
				bucket: "bucket",
				keys: ["blank.txt"],
				prefixes: [],
				destination: "   ",
				conflictPolicy: "overwrite",
			},
			summary: "No download destination selected.",
		},
		{
			name: "rejects exact file destinations for prefix or batch downloads before provider calls",
			request: {
				connectionId,
				bucket: "bucket",
				keys: ["file.txt"],
				prefixes: ["prefix/"],
				destination: "/tmp/bucky-downloads/file.txt",
				destinationKind: "file",
				conflictPolicy: "overwrite",
			},
			summary: "Exact file destinations are only valid for a single object download.",
		},
	])("$name", async ({ request, summary }) => {
		const logger = makeLogger();
		const adapter = makeAdapter(bundling(vi.fn()));
		const queue = new OperationQueue(adapter, logger);

		const report = await queue.startDownload(request);
		await waitForReport(queue, report.id);

		expect(queue.reports[0]).toEqual(expect.objectContaining({ status: "failed", summary }));
		expect(logger.warn).toHaveBeenCalledWith(
			"Operation failed: download",
			expect.objectContaining({ message: summary }),
		);
		expect(adapter.headObject).not.toHaveBeenCalled();
		expect(adapter.listObjectsRecursive).not.toHaveBeenCalled();
		expect(adapter.bundle).not.toHaveBeenCalled();
	});

	it("keeps failed reports terminal when operation failure logging fails", async () => {
		const logger = makeLogger();
		const unhandled: unknown[] = [];
		const onUnhandled = (reason: unknown): void => {
			unhandled.push(reason);
		};
		vi.mocked(logger.warn).mockRejectedValueOnce(new Error("log directory missing"));
		const queue = new OperationQueue(makeAdapter(), logger);
		try {
			process.on("unhandledRejection", onUnhandled);

			const report = await queue.startDownload({
				connectionId,
				bucket: "bucket",
				keys: ["file.txt"],
				prefixes: [],
				conflictPolicy: "overwrite",
			});
			await waitForReport(queue, report.id);
			await nextTick();

			expect(queue.reports[0]).toEqual(
				expect.objectContaining({
					status: "failed",
					summary: "No download destination selected.",
				}),
			);
			expect(logger.warn).toHaveBeenCalledWith(
				"Operation failed: download",
				expect.objectContaining({ message: "No download destination selected." }),
			);
			expect(unhandled).toEqual([]);
		} finally {
			process.off("unhandledRejection", onUnhandled);
		}
	});

	it("waits for queued recursive downloads before failing on listing errors", async () => {
		const root = await makeRoot();
		const finishBody = Promise.withResolvers<void>();
		let getStarted = false;
		let listingFailed = false;
		const warn = vi.fn(async () => undefined);
		const send = vi.fn(async (command: { constructor: { name: string } }) => {
			if (command.constructor.name !== "GetObjectCommand") {
				return { ContentLength: 5, ETag: MD5_HELLO };
			}
			getStarted = true;
			return {
				Body: Readable.from(
					(async function* () {
						await finishBody.promise;
						yield "hello";
					})(),
				),
			};
		});
		const adapter = makeAdapter({
			...bundling(send),
			listObjectsRecursive: vi.fn(async function* () {
				yield { key: "prefix/a.txt" };
				listingFailed = true;
				throw new Error("listing failed");
			}),
		});
		const queue = new OperationQueue(adapter, { warn } as unknown as Logger);
		try {
			const report = await queue.startDownload({
				connectionId,
				bucket: "bucket",
				keys: [],
				prefixes: ["prefix/"],
				destination: root,
				conflictPolicy: "overwrite",
			});

			await waitForCondition(() => getStarted && listingFailed);
			expect(queue.reports.find((item) => item.id === report.id)?.status).toBe("running");
			expect(warn).not.toHaveBeenCalled();

			finishBody.resolve();
			await waitForReport(queue, report.id);

			expect(await readFile(join(root, "prefix", "a.txt"), "utf8")).toBe("hello");
			expect(queue.reports.find((item) => item.id === report.id)).toEqual(
				expect.objectContaining({
					status: "failed",
					succeeded: 1,
					failed: 1,
					details: [
						expect.objectContaining({
							key: "prefix/a.txt",
							status: "succeeded",
						}),
					],
				}),
			);
			expect(warn).toHaveBeenCalledWith(
				"Operation failed: download",
				expect.objectContaining({ message: "listing failed" }),
			);
		} finally {
			finishBody.resolve();
		}
	});

	it.each([
		{
			name: "reports byte progress while discovering prefix objects",
			keys: [],
			prefixes: ["prefix/"],
			prefixWording: true,
		},
		{
			name: "reports byte progress without prefix wording for direct object downloads",
			keys: ["object.txt"],
			prefixes: [],
			prefixWording: false,
		},
	])("$name", async ({ keys, prefixes, prefixWording }) => {
		const root = await makeRoot();
		const continueListing = Promise.withResolvers<void>();
		const send = vi.fn().mockResolvedValueOnce({ ContentLength: 5 }).mockResolvedValueOnce({ Body: hangingReadable() });
		const adapter = makeAdapter({
			...bundling(send),
			listObjectsRecursive: vi.fn(async function* () {
				yield { key: "prefix/a.txt" };
				await continueListing.promise;
				yield { key: "prefix/b.txt" };
			}),
		});
		const queue = new OperationQueue(adapter, makeLogger());
		const summaries: string[] = [];
		queue.onChange(() => {
			const summary = queue.reports[0]?.summary;
			if (summary) {
				summaries.push(summary);
			}
		});
		try {
			const report = await queue.startDownload({
				connectionId,
				bucket: "bucket",
				keys,
				prefixes,
				destination: root,
				conflictPolicy: "overwrite",
			});

			await waitForCondition(() => summaries.some((summary) => summary.includes("3 B / 5 B downloaded")));
			expect(summaries.some((summary) => summary.includes("3 B / 5 B downloaded"))).toBe(true);
			expect(summaries.some((summary) => summary.includes("0 B / 0 B"))).toBe(false);
			expect(summaries.some((summary) => summary.includes("discovered from prefixes"))).toBe(prefixWording);
			expect(summaries.some((summary) => summary.includes("Prefix totals"))).toBe(prefixWording);

			queue.cancelOperation(report.id);
			continueListing.resolve();
			await waitForReport(queue, report.id);
		} finally {
			continueListing.resolve();
		}
	});

	it("keeps download pools isolated per connection", async () => {
		const root = await makeRoot();
		const primaryConnectionId = connectionId;
		const secondaryConnectionId = "conn-secondary" as ConnectionId;
		const primaryGate = Promise.withResolvers<void>();
		let activePrimaryGets = 0;
		let primaryGateReleased = false;
		let secondaryGetStarted = false;
		const sendForConnection = (id: ConnectionId) =>
			vi.fn(async (command: { constructor: { name: string } }) => {
				if (command.constructor.name !== "GetObjectCommand") {
					return { ContentLength: 5 };
				}
				if (id === primaryConnectionId) {
					activePrimaryGets += 1;
					await primaryGate.promise;
				} else {
					secondaryGetStarted = true;
				}
				return { Body: Readable.from(["hello"]) };
			});
		const adapter = makeAdapter({
			bundle: vi.fn(async (id: ConnectionId) => ({
				client: { send: sendForConnection(id) },
				connection: {},
				secret: {},
			})) as unknown as S3Adapter["bundle"],
		});
		const queue = new OperationQueue(adapter, makeLogger());
		const primaryKeys = Array.from(
			{ length: DEFAULT_CONNECTION_CONCURRENCY },
			(_item, index) => `primary-${index}.txt`,
		);
		try {
			const primaryReport = await queue.startDownload({
				connectionId: primaryConnectionId,
				bucket: "bucket",
				keys: primaryKeys,
				prefixes: [],
				destination: root,
				conflictPolicy: "overwrite",
			});
			await waitForCondition(() => activePrimaryGets === DEFAULT_CONNECTION_CONCURRENCY);

			const secondaryReport = await queue.startDownload({
				connectionId: secondaryConnectionId,
				bucket: "bucket",
				keys: ["secondary.txt"],
				prefixes: [],
				destination: root,
				conflictPolicy: "overwrite",
			});

			await waitForCondition(() => secondaryGetStarted);
			expect(primaryGateReleased).toBe(false);
			await waitForReport(queue, secondaryReport.id);
			expect(queue.reports.find((report) => report.id === secondaryReport.id)?.status).toBe("succeeded");

			primaryGateReleased = true;
			primaryGate.resolve();
			await waitForReport(queue, primaryReport.id);
		} finally {
			primaryGateReleased = true;
			primaryGate.resolve();
		}
	});
});

describe("operationQueue download progress summaries", () => {
	it("updates non-prefix download summaries from queued counts and byte progress", async () => {
		const root = await makeRoot();
		const held = Promise.withResolvers<void>();
		const send = vi.fn(async (command: { constructor: { name: string }; input: { Key: string } }) => {
			const first = command.input.Key === "first.txt";
			if (command.constructor.name === "HeadObjectCommand") return { ContentLength: first ? 3 : 2 };
			if (!first) await held.promise;
			return { Body: Readable.from([first ? "abc" : "de"]) };
		});
		const queue = new OperationQueue(makeAdapter(bundling(send)), makeLogger());
		const expected = "Download running: 2 queued, 1 complete, 3 B / 5 B downloaded.";

		const report = await queue.startDownload({
			connectionId,
			bucket: "bucket",
			keys: ["first.txt", "second.txt"],
			prefixes: [],
			destination: root,
			conflictPolicy: "overwrite",
		});
		try {
			await waitForCondition(() => queue.reports[0]?.summary === expected || queue.reports[0]?.status !== "running");
			expect(queue.reports[0]?.summary).toBe(expected);
		} finally {
			held.resolve();
			await waitForReport(queue, report.id);
		}
	});

	it("tracks prefix discoveries and listing summaries", async () => {
		const root = await makeRoot();
		const listed = Promise.withResolvers<void>();
		const held = Promise.withResolvers<void>();
		const send = vi.fn(async () => {
			await held.promise;
			throw new Error("Canceled blocked download");
		});
		const adapter = makeAdapter({
			...bundling(send),
			listObjectsRecursive: vi.fn(async function* () {
				await listed.promise;
				yield { key: "logs/app.log" };
			}),
		});
		const queue = new OperationQueue(adapter, makeLogger());
		const summaries: string[] = [];
		queue.onChange(() => {
			const summary = queue.reports[0]?.summary;
			if (summary && summary !== summaries.at(-1)) summaries.push(summary);
		});

		const report = await queue.startDownload({
			connectionId,
			bucket: "bucket",
			keys: [],
			prefixes: ["logs/"],
			destination: root,
			conflictPolicy: "overwrite",
		});
		try {
			await waitForCondition(() => vi.mocked(adapter.listObjectsRecursive).mock.calls.length === 1);
			listed.resolve();
			await waitForCondition(() => send.mock.calls.length === 1);

			expect(summaries.slice(-2)).toEqual([
				"Download running: listing logs/ (0 discovered from prefixes). Prefix totals are still being discovered.",
				"Download running: 1 queued, 1 discovered from prefixes, 0 complete, 0 B downloaded. Prefix totals are still being discovered.",
			]);
		} finally {
			queue.cancelOperation(report.id);
			held.resolve();
			await waitForReport(queue, report.id);
		}
	});
});
