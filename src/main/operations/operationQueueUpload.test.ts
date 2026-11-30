import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_CONNECTION_CONCURRENCY } from "../../shared/constants.js";
import type { ConnectionId, OperationReport, TransferItem } from "../../shared/types.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import { OperationQueue } from "./operationQueue.js";
import { drainReadable, makeAdapter, makeLogger, waitForCondition, waitForReport } from "./operationQueueTestUtils.js";

type PutObjectInput = Parameters<S3Adapter["putObject"]>[0];

const connectionId = "conn" as ConnectionId;

let root: string;
const openGates: Array<() => void> = [];

beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), "bucky-upload-queue-"));
});

afterEach(async () => {
	for (const release of openGates.splice(0)) {
		release();
	}
	await rm(root, { force: true, recursive: true });
});

function gate(): { promise: Promise<void>; resolve: () => void } {
	const pending = Promise.withResolvers<void>();
	openGates.push(pending.resolve);
	return pending;
}

function reportFor(queue: OperationQueue, id: string): OperationReport | undefined {
	return queue.reports.find((item) => item.id === id);
}

function drainingPutObject(): S3Adapter["putObject"] {
	return vi.fn<S3Adapter["putObject"]>(async (input) => {
		await drainReadable(input.body);
	});
}

function forbiddenPutObject(message: string): S3Adapter["putObject"] {
	return vi.fn<S3Adapter["putObject"]>(async () => {
		throw new Error(message);
	}) as S3Adapter["putObject"];
}

function headObjectHit(key: string): S3Adapter["headObject"] {
	return vi.fn<S3Adapter["headObject"]>(async () => ({
		bucket: "bucket",
		key,
		escapedKey: key,
		s3Uri: `s3://bucket/${key}`,
		metadata: {},
	})) as S3Adapter["headObject"];
}

function headObjectDenied(): S3Adapter["headObject"] {
	return vi.fn<S3Adapter["headObject"]>(async () => {
		throw {
			name: "AccessDenied",
			message: "Access denied",
			$metadata: { httpStatusCode: 403, requestId: "REQ-UPLOAD-HEAD" },
		};
	}) as S3Adapter["headObject"];
}

function cancelWhen(queue: OperationQueue, ready: (report: OperationReport) => boolean): void {
	let canceled = false;
	queue.onChange(() => {
		const report = queue.reports.find((item) => item.kind === "upload");
		if (!canceled && report?.status === "running" && ready(report)) {
			canceled = true;
			queue.cancelOperation(report.id);
		}
	});
}

async function saturateConnection(): Promise<{
	hold: (input: PutObjectInput) => Promise<void>;
	isSaturated: () => boolean;
	paths: string[];
	release: () => void;
}> {
	const paths = Array.from({ length: DEFAULT_CONNECTION_CONCURRENCY }, (_item, index) =>
		join(root, `blocker-${index}.txt`),
	);
	await Promise.all(paths.map((path, index) => writeFile(path, `blocker-${index}`)));
	const blocked = gate();
	const running = new Set<string>();
	return {
		hold: async (input) => {
			running.add(input.key);
			await blocked.promise;
			await drainReadable(input.body);
		},
		isSaturated: () => running.size === DEFAULT_CONNECTION_CONCURRENCY,
		paths,
		release: blocked.resolve,
	};
}

describe("operationQueue upload operation", () => {
	it("uploads selected files and directory trees under the requested prefix", async () => {
		const filePath = join(root, "README.md");
		const directoryPath = join(root, "site");
		await mkdir(join(directoryPath, "assets"), { recursive: true });
		await writeFile(filePath, "hello");
		await writeFile(join(directoryPath, "index.html"), "<h1>Home</h1>");
		await writeFile(join(directoryPath, "assets", "app.css"), "body{}");
		const putObject = drainingPutObject();
		const adapter = makeAdapter({ putObject });
		const queue = new OperationQueue(adapter, makeLogger());

		const report = await queue.startUpload({
			connectionId: " conn ",
			bucket: " bucket ",
			prefix: "docs",
			paths: [filePath, directoryPath],
			conflictPolicy: "overwrite",
		});

		await waitForReport(queue, report.id);

		expect(adapter.headObject).not.toHaveBeenCalled();
		expect(
			vi
				.mocked(putObject)
				.mock.calls.map((call) => call[0].key)
				.sort(),
		).toEqual(["docs/README.md", "docs/site/assets/app.css", "docs/site/index.html"]);
		expect(
			vi
				.mocked(putObject)
				.mock.calls.map((call) => call[0].size)
				.sort((a, b) => (a ?? 0) - (b ?? 0)),
		).toEqual([5, 6, 13]);
		expect(reportFor(queue, report.id)).toEqual(
			expect.objectContaining({
				kind: "upload",
				status: "succeeded",
				itemCount: 3,
				succeeded: 3,
			}),
		);
		expect(queue.transfers).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					kind: "upload",
					key: "docs/README.md",
					bytesDone: 5,
					bytesTotal: 5,
					status: "succeeded",
				}),
			]),
		);
	});

	it("updates upload summaries from queued counts and byte progress", async () => {
		const firstPath = join(root, "first.txt");
		const secondPath = join(root, "second.txt");
		await writeFile(firstPath, "abc");
		await writeFile(secondPath, "de");
		const held = gate();
		const adapter = makeAdapter({
			headObject: vi.fn<S3Adapter["headObject"]>(async (_connectionId, _bucket, key) => {
				if (key === "uploads/second.txt") await held.promise;
				throw { name: "NoSuchKey", message: "missing", $metadata: { httpStatusCode: 404 } };
			}),
			putObject: drainingPutObject(),
		});
		const queue = new OperationQueue(adapter, makeLogger());
		const expected = "Upload running: 2 queued, 1 complete, 3 B / 5 B uploaded.";

		const report = await queue.startUpload({
			connectionId,
			bucket: "bucket",
			prefix: "uploads/",
			paths: [firstPath, secondPath],
			conflictPolicy: "skip",
		});
		await waitForCondition(() => {
			const current = reportFor(queue, report.id);
			return current?.summary === expected || current?.status !== "running";
		});

		expect(reportFor(queue, report.id)?.summary).toBe(expected);
		held.resolve();
		await waitForReport(queue, report.id);
	});

	it("ignores non-file entries inside uploaded directories", async () => {
		const directoryPath = join(root, "site");
		await mkdir(directoryPath);
		await writeFile(join(directoryPath, "index.html"), "<h1>Home</h1>");
		await symlink(join(directoryPath, "index.html"), join(directoryPath, "linked.html"));
		const putObject = drainingPutObject();
		const adapter = makeAdapter({ putObject });
		const queue = new OperationQueue(adapter, makeLogger());

		const report = await queue.startUpload({
			connectionId,
			bucket: "bucket",
			prefix: "docs/",
			paths: [directoryPath],
			conflictPolicy: "overwrite",
		});
		await waitForReport(queue, report.id);

		expect(vi.mocked(putObject).mock.calls.map((call) => call[0].key)).toEqual(["docs/site/index.html"]);
		expect(reportFor(queue, report.id)).toEqual(
			expect.objectContaining({
				status: "succeeded",
				itemCount: 1,
				succeeded: 1,
			}),
		);
	});

	it("finishes empty upload directories without provider writes", async () => {
		const directoryPath = join(root, "empty");
		await mkdir(directoryPath);
		const adapter = makeAdapter();
		const queue = new OperationQueue(adapter, makeLogger());

		const report = await queue.startUpload({
			connectionId,
			bucket: "bucket",
			prefix: "uploads/",
			paths: [directoryPath],
			conflictPolicy: "overwrite",
		});
		await waitForReport(queue, report.id);

		expect(adapter.putObject).not.toHaveBeenCalled();
		expect(queue.transfers).toHaveLength(0);
		expect(reportFor(queue, report.id)).toEqual(
			expect.objectContaining({
				status: "succeeded",
				itemCount: 0,
				succeeded: 0,
				summary: "upload finished: 0 succeeded, 0 failed, 0 canceled, 0 skipped.",
			}),
		);
	});

	it("fails non-regular upload paths before provider writes", async () => {
		const filePath = join(root, "source.txt");
		const symlinkPath = join(root, "linked.txt");
		await writeFile(filePath, "linked");
		await symlink(filePath, symlinkPath);
		const adapter = makeAdapter();
		const queue = new OperationQueue(adapter, makeLogger());

		const report = await queue.startUpload({
			connectionId,
			bucket: "bucket",
			prefix: "uploads/",
			paths: [symlinkPath],
			conflictPolicy: "overwrite",
		});
		await waitForReport(queue, report.id);

		expect(adapter.putObject).not.toHaveBeenCalled();
		expect(reportFor(queue, report.id)).toEqual(
			expect.objectContaining({
				status: "failed",
				failed: 1,
				summary: "Upload paths must be regular files or directories.",
			}),
		);
	});

	it("rejects malformed upload requests before reports or provider calls", async () => {
		const adapter = makeAdapter();
		const queue = new OperationQueue(adapter, makeLogger());

		await expect(queue.startUpload(undefined)).rejects.toThrow("Upload input must be an object");

		expect(queue.reports).toHaveLength(0);
		expect(adapter.headObject).not.toHaveBeenCalled();
		expect(adapter.putObject).not.toHaveBeenCalled();
	});
});

describe("operationQueue upload remote conflict policies", () => {
	it.each([
		{
			expectedDetail: { key: "uploads/exists.txt", status: "succeeded" },
			expectedHeadKeys: [],
			expectedPuts: [{ key: "uploads/exists.txt", size: 7 }],
			expectedReport: { status: "succeeded", succeeded: 1 },
			headObject: () => headObjectHit("uploads/exists.txt"),
			name: "overwrite writes without probing the remote object",
			policy: "overwrite" as const,
			prefix: "uploads/",
		},
		{
			expectedDetail: {
				key: "uploads/exists.txt",
				status: "skipped",
				message: "Skipped existing remote object.",
			},
			expectedHeadKeys: ["uploads/exists.txt"],
			expectedPuts: [],
			expectedReport: { kind: "upload", status: "skipped", itemCount: 1, succeeded: 0 },
			headObject: () => headObjectHit("uploads/exists.txt"),
			name: "skip leaves existing remote objects untouched",
			policy: "skip" as const,
			prefix: "uploads/",
		},
		{
			expectedDetail: {
				key: "uploads/exists.txt",
				status: "canceled",
				message: "Canceled because the remote object already exists.",
			},
			expectedHeadKeys: ["uploads/exists.txt"],
			expectedPuts: [],
			expectedReport: { status: "canceled", canceled: 1 },
			headObject: () => headObjectHit("uploads/exists.txt"),
			name: "cancel stops upload items that already exist remotely",
			policy: "cancel" as const,
			prefix: "uploads/",
		},
		{
			expectedDetail: { key: "exists.txt", status: "succeeded" },
			expectedHeadKeys: ["exists.txt"],
			expectedPuts: [{ key: "exists.txt", size: 7 }],
			expectedReport: { status: "succeeded", succeeded: 1, failed: 0 },
			headObject: undefined,
			name: "skip uploads when the conflict probe finds no existing object",
			policy: "skip" as const,
			prefix: undefined,
		},
		{
			expectedDetail: {
				key: "uploads/exists.txt",
				status: "failed",
				error: expect.objectContaining({ category: "access-denied" }),
			},
			expectedHeadKeys: ["uploads/exists.txt"],
			expectedPuts: [],
			expectedReport: { status: "failed", failed: 1, retryable: true },
			headObject: headObjectDenied,
			name: "non-missing conflict probe errors fail the upload",
			policy: "skip" as const,
			prefix: "uploads/",
		},
	])("$name", async (row) => {
		const filePath = join(root, "exists.txt");
		await writeFile(filePath, "present");
		const putObject = drainingPutObject();
		const adapter = makeAdapter({
			putObject,
			...(row.headObject ? { headObject: row.headObject() } : {}),
		});
		const queue = new OperationQueue(adapter, makeLogger());

		const report = await queue.startUpload({
			connectionId,
			bucket: "bucket",
			prefix: row.prefix,
			paths: [filePath],
			conflictPolicy: row.policy,
		});
		await waitForReport(queue, report.id);

		expect(vi.mocked(adapter.headObject).mock.calls).toEqual(
			row.expectedHeadKeys.map((key) => [
				connectionId,
				"bucket",
				key,
				false,
				expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
			]),
		);
		expect(vi.mocked(putObject).mock.calls.map((call) => ({ key: call[0].key, size: call[0].size }))).toEqual(
			row.expectedPuts,
		);
		expect(reportFor(queue, report.id)).toEqual(expect.objectContaining(row.expectedReport));
		expect(reportFor(queue, report.id)?.details[0]).toEqual(expect.objectContaining(row.expectedDetail));
	});
});

describe("operationQueue upload stream failures", () => {
	it("fails a disappeared source and allows retry after the file is restored", async () => {
		const filePath = join(root, "disappeared.txt");
		await writeFile(filePath, "restored");
		let removeSource = true;
		let providerSettled = false;
		const putObject = vi.fn<S3Adapter["putObject"]>(async (input) => {
			try {
				await drainReadable(input.body);
			} finally {
				providerSettled = true;
			}
		});
		const adapter = makeAdapter({
			headObject: vi.fn<S3Adapter["headObject"]>(async () => {
				if (removeSource) {
					removeSource = false;
					await rm(filePath);
				}
				throw {
					name: "NoSuchKey",
					message: "missing",
					$metadata: { httpStatusCode: 404 },
				};
			}),
			putObject,
		});
		const queue = new OperationQueue(adapter, makeLogger());
		const report = await queue.startUpload({
			connectionId,
			bucket: "bucket",
			paths: [filePath],
			conflictPolicy: "skip",
		});

		try {
			await waitForReport(queue, report.id, { timeoutMs: 1000 });

			expect(providerSettled).toBe(true);
			expect(putObject).toHaveBeenCalledTimes(1);
			expect(putObject.mock.calls[0]![0].abortSignal?.aborted).toBe(true);
			expect(putObject.mock.calls[0]![0].body.destroyed).toBe(true);
			expect(reportFor(queue, report.id)).toEqual(
				expect.objectContaining({
					status: "failed",
					failed: 1,
					succeeded: 0,
					canceled: 0,
					retryable: true,
					details: [
						expect.objectContaining({
							key: "disappeared.txt",
							status: "failed",
							error: expect.objectContaining({ message: expect.stringContaining("ENOENT") }),
						}),
					],
				}),
			);
			const transfer = queue.transfers[0]!;
			expect(transfer).toEqual(
				expect.objectContaining({
					status: "failed",
					bytesDone: 0,
					completedAt: expect.any(String),
					error: expect.objectContaining({ message: expect.stringContaining("ENOENT") }),
				}),
			);

			await writeFile(filePath, "restored");
			const retriedReport = await queue.retryTransfer(transfer.id);
			await waitForReport(queue, retriedReport.id);

			expect(putObject).toHaveBeenCalledTimes(2);
			expect(reportFor(queue, retriedReport.id)).toEqual(
				expect.objectContaining({ status: "succeeded", succeeded: 1, failed: 0 }),
			);
			expect(queue.transfers[0]).toEqual(expect.objectContaining({ status: "succeeded", attempts: 2, bytesDone: 8 }));
		} finally {
			queue.cancelOperation(report.id);
			for (const [input] of putObject.mock.calls) {
				input.body.destroy();
			}
			await waitForReport(queue, report.id, { timeoutMs: 1000 });
		}
	});

	it("closes the upload body and preserves an early provider rejection", async () => {
		const filePath = join(root, "rejected.txt");
		await writeFile(filePath, "rejected");
		const putObject = vi.fn<S3Adapter["putObject"]>(async () => {
			throw {
				name: "AccessDenied",
				message: "Access denied",
				$metadata: { httpStatusCode: 403, requestId: "REQ-UPLOAD-PUT" },
			};
		});
		const adapter = makeAdapter({ putObject });
		const queue = new OperationQueue(adapter, makeLogger());
		const report = await queue.startUpload({
			connectionId,
			bucket: "bucket",
			paths: [filePath],
			conflictPolicy: "overwrite",
		});

		try {
			await waitForReport(queue, report.id);

			expect(putObject).toHaveBeenCalledTimes(1);
			expect(putObject.mock.calls[0]![0].abortSignal?.aborted).toBe(true);
			expect(putObject.mock.calls[0]![0].body.destroyed).toBe(true);
			expect(queue.transfers[0]).toEqual(
				expect.objectContaining({ status: "failed", completedAt: expect.any(String) }),
			);
			expect(reportFor(queue, report.id)).toEqual(
				expect.objectContaining({
					status: "failed",
					failed: 1,
					canceled: 0,
					retryable: true,
					details: [
						expect.objectContaining({
							status: "failed",
							error: expect.objectContaining({
								category: "access-denied",
								providerRequestId: "REQ-UPLOAD-PUT",
							}),
						}),
					],
				}),
			);
		} finally {
			for (const [input] of putObject.mock.calls) {
				await drainReadable(input.body).catch(() => undefined);
			}
		}
	});
});

describe("operationQueue upload cancellation", () => {
	it.each(["operation", "transfer"] as const)(
		"closes a running upload body when its %s is canceled",
		async (target) => {
			const filePath = join(root, "slow.txt");
			const started = gate();
			const release = gate();
			await writeFile(filePath, "slow");
			const putObject = vi.fn<S3Adapter["putObject"]>(async (input) => {
				const abortSignal = input.abortSignal!;
				await new Promise<void>((resolve, reject) => {
					const abort = (): void => reject(abortSignal.reason);
					abortSignal.addEventListener("abort", abort, { once: true });
					void release.promise.then(() => {
						abortSignal.removeEventListener("abort", abort);
						resolve();
					});
					started.resolve();
				});
			});
			const adapter = makeAdapter({ putObject });
			const queue = new OperationQueue(adapter, makeLogger());

			const report = await queue.startUpload({
				connectionId,
				bucket: "bucket",
				prefix: "uploads/",
				paths: [filePath],
				conflictPolicy: "overwrite",
			});
			try {
				await started.promise;
				if (target === "operation") {
					queue.cancelOperation(report.id);
				} else {
					queue.cancelTransfer(queue.transfers[0]!.id);
				}
				await waitForReport(queue, report.id);

				expect(putObject.mock.calls[0]![0].abortSignal?.aborted).toBe(true);
				expect(putObject.mock.calls[0]![0].body.destroyed).toBe(true);
				expect(reportFor(queue, report.id)).toEqual(
					expect.objectContaining({
						status: "canceled",
						canceled: 1,
						failed: 0,
						details: [expect.objectContaining({ status: "canceled", message: "Canceled." })],
					}),
				);
				expect(queue.transfers[0]).toEqual(
					expect.objectContaining({
						status: "canceled",
						message: "Canceled.",
						completedAt: expect.any(String),
					}),
				);
			} finally {
				release.resolve();
				for (const [input] of putObject.mock.calls) {
					await drainReadable(input.body).catch(() => undefined);
				}
			}
		},
	);

	it("cancels queued uploads before they start", async () => {
		const blockers = await saturateConnection();
		const queuedPath = join(root, "queued.txt");
		await writeFile(queuedPath, "queued");
		const putObject = vi.fn<S3Adapter["putObject"]>(blockers.hold);
		const adapter = makeAdapter({ putObject });
		const queue = new OperationQueue(adapter, makeLogger());

		const report = await queue.startUpload({
			connectionId,
			bucket: "bucket",
			prefix: "uploads/",
			paths: [...blockers.paths, queuedPath],
			conflictPolicy: "overwrite",
		});

		await waitForCondition(() => blockers.isSaturated() && queue.transfers.some((item) => item.status === "queued"));
		const queued = queue.transfers.find((item) => item.status === "queued")!;
		queue.cancelTransfer(queued.id);
		const canceledSnapshot = {
			status: queued.status,
			message: queued.message,
			completedAt: queued.completedAt,
		};
		expect(canceledSnapshot).toEqual(
			expect.objectContaining({
				status: "canceled",
				message: "Canceled before upload started.",
				completedAt: expect.any(String),
			}),
		);

		blockers.release();
		await waitForReport(queue, report.id);

		expect({
			status: queued.status,
			message: queued.message,
			completedAt: queued.completedAt,
		}).toEqual(canceledSnapshot);
		expect(putObject.mock.calls.some((call) => call[0].key === queued.key)).toBe(false);
		expect(reportFor(queue, report.id)).toEqual(
			expect.objectContaining({
				status: "canceled",
				succeeded: DEFAULT_CONNECTION_CONCURRENCY,
				canceled: 1,
			}),
		);
		expect(reportFor(queue, report.id)?.details).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					key: queued.key,
					status: "canceled",
					message: "Canceled before upload started.",
				}),
			]),
		);
	});

	it.each([
		{
			name: "cancels directory uploads during discovery before transfer rows are queued",
			async setup(): Promise<string> {
				const directoryPath = join(root, "site");
				await mkdir(directoryPath);
				await writeFile(join(directoryPath, "index.html"), "<h1>Home</h1>");
				return directoryPath;
			},
		},
		{
			name: "cancels upload discovery failures when the operation was already aborted",
			async setup(): Promise<string> {
				return join(root, "missing.txt");
			},
		},
	])("$name", async (row) => {
		const path = await row.setup();
		const adapter = makeAdapter({
			putObject: forbiddenPutObject("upload should not start after discovery cancellation"),
		});
		const queue = new OperationQueue(adapter, makeLogger());

		const report = await queue.startUpload({
			connectionId,
			bucket: "bucket",
			prefix: "uploads/",
			paths: [path],
			conflictPolicy: "overwrite",
		});
		queue.cancelOperation(report.id);
		await waitForReport(queue, report.id);

		expect(adapter.putObject).not.toHaveBeenCalled();
		expect(queue.transfers).toHaveLength(0);
		expect(reportFor(queue, report.id)).toEqual(
			expect.objectContaining({
				status: "canceled",
				succeeded: 0,
				failed: 0,
				canceled: 0,
				summary: "upload canceled: 0 succeeded, 0 failed, 0 canceled, 0 skipped.",
			}),
		);
	});

	it("cancels uploads from the running notification before discovering local paths", async () => {
		const filePath = join(root, "queued.txt");
		await writeFile(filePath, "queued");
		const adapter = makeAdapter({
			putObject: forbiddenPutObject("upload should not start after immediate cancellation"),
		});
		const queue = new OperationQueue(adapter, makeLogger());
		cancelWhen(queue, (report) => report.summary.startsWith("Upload running:"));

		const report = await queue.startUpload({
			connectionId,
			bucket: "bucket",
			prefix: "uploads/",
			paths: [filePath],
			conflictPolicy: "overwrite",
		});
		await waitForReport(queue, report.id);

		expect(adapter.putObject).not.toHaveBeenCalled();
		expect(queue.transfers).toHaveLength(0);
		expect(reportFor(queue, report.id)).toEqual(
			expect.objectContaining({
				status: "canceled",
				succeeded: 0,
				failed: 0,
				canceled: 0,
				summary: "upload canceled: 0 succeeded, 0 failed, 0 canceled, 0 skipped.",
			}),
		);
	});

	it("stops queueing discovered upload files after operation cancellation", async () => {
		const directoryPath = join(root, "site");
		await mkdir(directoryPath);
		await writeFile(join(directoryPath, "a.txt"), "a");
		await writeFile(join(directoryPath, "b.txt"), "b");
		await writeFile(join(directoryPath, "c.txt"), "c");
		const adapter = makeAdapter({
			putObject: forbiddenPutObject("upload should not start after queue-time cancellation"),
		});
		const queue = new OperationQueue(adapter, makeLogger());
		cancelWhen(queue, () => queue.transfers.length > 0);

		const report = await queue.startUpload({
			connectionId,
			bucket: "bucket",
			prefix: "uploads/",
			paths: [directoryPath],
			conflictPolicy: "overwrite",
		});
		await waitForReport(queue, report.id);

		expect(adapter.putObject).not.toHaveBeenCalled();
		expect(queue.transfers).toHaveLength(1);
		expect(queue.transfers[0]).toEqual(
			expect.objectContaining({
				key: expect.stringMatching(/^uploads\/site\/[abc]\.txt$/u),
				status: "canceled",
				message: "Canceled before upload started.",
			}),
		);
		expect(reportFor(queue, report.id)).toEqual(
			expect.objectContaining({
				status: "canceled",
				succeeded: 0,
				failed: 0,
				canceled: 1,
				summary: "upload canceled: 0 succeeded, 0 failed, 1 canceled, 0 skipped.",
			}),
		);
		expect(reportFor(queue, report.id)?.details).toEqual([
			expect.objectContaining({
				key: queue.transfers[0]!.key,
				status: "canceled",
				message: "Canceled before upload started.",
			}),
		]);
	});

	it("stops walking sibling upload directory entries after operation cancellation", async () => {
		const directoryPath = join(root, "site");
		await mkdir(join(directoryPath, "a"), { recursive: true });
		await writeFile(join(directoryPath, "a", "one.txt"), "one");
		await writeFile(join(directoryPath, "z.txt"), "z");
		const adapter = makeAdapter({
			putObject: forbiddenPutObject("upload should not start after nested walk cancellation"),
		});
		const queue = new OperationQueue(adapter, makeLogger());
		cancelWhen(queue, () => queue.transfers.length > 0);

		const report = await queue.startUpload({
			connectionId,
			bucket: "bucket",
			prefix: "uploads/",
			paths: [directoryPath],
			conflictPolicy: "overwrite",
		});
		await waitForReport(queue, report.id);

		expect(adapter.putObject).not.toHaveBeenCalled();
		expect(queue.transfers).toHaveLength(1);
		expect(queue.transfers[0]).toEqual(
			expect.objectContaining({
				key: expect.stringMatching(/^uploads\/site\/(?:a\/one|z)\.txt$/u),
				status: "canceled",
				message: "Canceled before upload started.",
			}),
		);
		expect(reportFor(queue, report.id)).toEqual(
			expect.objectContaining({
				status: "canceled",
				succeeded: 0,
				failed: 0,
				canceled: 1,
				summary: "upload canceled: 0 succeeded, 0 failed, 1 canceled, 0 skipped.",
			}),
		);
	});
});

describe("operationQueue upload retry", () => {
	it("retries failed upload transfers", async () => {
		const filePath = join(root, "retry.txt");
		await writeFile(filePath, "retry");
		let attempts = 0;
		const putObject = vi.fn<S3Adapter["putObject"]>(async (input) => {
			attempts += 1;
			await drainReadable(input.body);
			if (attempts === 1) {
				throw new Error("temporary upload failure");
			}
		});
		const adapter = makeAdapter({ putObject });
		const queue = new OperationQueue(adapter, makeLogger());

		const failedReport = await queue.startUpload({
			connectionId,
			bucket: "bucket",
			prefix: "uploads/",
			paths: [filePath],
			conflictPolicy: "overwrite",
		});
		await waitForReport(queue, failedReport.id);
		const transfer = queue.transfers[0]!;
		expect(transfer.status).toBe("failed");

		const retryReport = await queue.retryTransfer(transfer.id);
		await waitForReport(queue, retryReport.id);

		expect(retryReport.kind).toBe("upload");
		expect(putObject).toHaveBeenCalledTimes(2);
		expect(queue.transfers[0]).toEqual(
			expect.objectContaining({
				status: "succeeded",
				attempts: 2,
				bytesDone: 5,
				bytesTotal: 5,
				message: "Upload complete.",
			}),
		);
	});

	it("resets failed transfer state for a queued retry report", async () => {
		const filePath = join(root, "retry.txt");
		await writeFile(filePath, "retry");
		const putObject = vi.fn<S3Adapter["putObject"]>(async (input) => {
			await drainReadable(input.body);
			if (putObject.mock.calls.length === 1) {
				throw new Error("provider denied");
			}
		});
		const queue = new OperationQueue(makeAdapter({ putObject }), makeLogger());
		const failedReport = await queue.startUpload({
			connectionId,
			bucket: "bucket",
			prefix: "uploads/",
			paths: [filePath],
			conflictPolicy: "overwrite",
		});
		await waitForReport(queue, failedReport.id);
		const transfer = queue.transfers[0]!;
		expect(transfer).toEqual(
			expect.objectContaining({
				operationId: failedReport.id,
				status: "failed",
				message: "provider denied",
				error: expect.objectContaining({ message: "provider denied" }),
				startedAt: expect.any(String),
				completedAt: expect.any(String),
				bytesDone: 5,
				bytesTotal: 5,
			}),
		);
		let queuedForRetry: TransferItem | undefined;
		queue.onChange(() => {
			if (transfer.status === "queued") queuedForRetry ??= structuredClone(transfer);
		});

		const retryReport = await queue.retryTransfer(transfer.id);
		await waitForReport(queue, retryReport.id);

		expect(queuedForRetry).toEqual(
			expect.objectContaining({
				operationId: retryReport.id,
				status: "queued",
				message: "Retry queued.",
				error: undefined,
				startedAt: undefined,
				completedAt: undefined,
				bytesDone: 0,
				bytesTotal: undefined,
			}),
		);
	});

	it("retries each failed detail with the first failed item recorded for its key", async () => {
		const firstPath = join(root, "first", "same.txt");
		const secondPath = join(root, "second", "same.txt");
		await mkdir(join(root, "first"));
		await mkdir(join(root, "second"));
		await writeFile(firstPath, "first");
		await writeFile(secondPath, "second");
		let failing = true;
		const releaseSecond = gate();
		const uploaded: string[] = [];
		const putObject = vi.fn<S3Adapter["putObject"]>(async (input) => {
			const call = putObject.mock.calls.length;
			const chunks: Buffer[] = [];
			for await (const chunk of input.body) chunks.push(chunk as Buffer);
			if (failing) {
				if (call === 2) await releaseSecond.promise;
				throw new Error("temporary upload failure");
			}
			uploaded.push(Buffer.concat(chunks).toString());
		});
		const queue = new OperationQueue(makeAdapter({ putObject }), makeLogger());

		const failedReport = await queue.startUpload({
			connectionId,
			bucket: "bucket",
			prefix: "uploads/",
			paths: [firstPath, secondPath],
			conflictPolicy: "overwrite",
		});
		await waitForCondition(() => reportFor(queue, failedReport.id)?.failed === 1);
		releaseSecond.resolve();
		await waitForReport(queue, failedReport.id);
		const failed = reportFor(queue, failedReport.id)!;
		expect(failed.details.map((detail) => [detail.key, detail.status])).toEqual([
			["uploads/same.txt", "failed"],
			["uploads/same.txt", "failed"],
		]);
		failed.details.push({ key: "uploads/missing.txt", status: "failed", message: "Missing retry item" });

		failing = false;
		const retryReport = await queue.retryOperation(failedReport.id);
		await waitForReport(queue, retryReport.id);

		expect(uploaded).toEqual(["first", "first"]);
		expect(reportFor(queue, retryReport.id)).toEqual(expect.objectContaining({ status: "succeeded", succeeded: 2 }));
	});

	it("retries only failed upload report items", async () => {
		const okPath = join(root, "ok.txt");
		const retryPath = join(root, "retry.txt");
		await writeFile(okPath, "ok");
		await writeFile(retryPath, "retry");
		let retryAttempts = 0;
		const putObject = vi.fn<S3Adapter["putObject"]>(async (input) => {
			await drainReadable(input.body);
			if (input.key === "uploads/retry.txt") {
				retryAttempts += 1;
				if (retryAttempts === 1) {
					throw new Error("temporary upload failure");
				}
			}
		});
		const adapter = makeAdapter({ putObject });
		const queue = new OperationQueue(adapter, makeLogger());

		const failedReport = await queue.startUpload({
			connectionId,
			bucket: "bucket",
			prefix: "uploads/",
			paths: [okPath, retryPath],
			conflictPolicy: "overwrite",
		});
		await waitForReport(queue, failedReport.id);
		expect(reportFor(queue, failedReport.id)).toEqual(
			expect.objectContaining({
				status: "failed",
				succeeded: 1,
				failed: 1,
				retryable: true,
			}),
		);

		const retryReport = await queue.retryOperation(failedReport.id);
		await waitForReport(queue, retryReport.id);

		expect(putObject.mock.calls.map((call) => call[0].key)).toEqual([
			"uploads/ok.txt",
			"uploads/retry.txt",
			"uploads/retry.txt",
		]);
		expect(reportFor(queue, retryReport.id)).toEqual(
			expect.objectContaining({
				kind: "upload",
				status: "succeeded",
				succeeded: 1,
				failed: 0,
			}),
		);
	});

	it("rejects upload operation retries when failed details no longer match attempted items", async () => {
		const filePath = join(root, "retry.txt");
		await writeFile(filePath, "retry");
		const adapter = makeAdapter({
			putObject: vi.fn<S3Adapter["putObject"]>(async (input) => {
				await drainReadable(input.body);
				throw new Error("temporary upload failure");
			}),
		});
		const queue = new OperationQueue(adapter, makeLogger());

		const failedReport = await queue.startUpload({
			connectionId,
			bucket: "bucket",
			prefix: "uploads/",
			paths: [filePath],
			conflictPolicy: "overwrite",
		});
		await waitForReport(queue, failedReport.id);
		const failed = reportFor(queue, failedReport.id)!;
		expect(failed).toEqual(
			expect.objectContaining({
				status: "failed",
				retryable: true,
			}),
		);

		failed.details = [
			{
				key: "uploads/missing.txt",
				status: "failed",
				message: "Old failed detail from a stale report.",
			},
		];

		await expect(queue.retryOperation(failedReport.id)).rejects.toThrow(
			"Upload report has no failed file uploads to retry.",
		);
		expect(adapter.putObject).toHaveBeenCalledTimes(1);
	});

	it("cancels queued upload transfer retries before provider writes", async () => {
		const filePath = join(root, "retry.txt");
		await writeFile(filePath, "retry");
		const blockers = await saturateConnection();
		let retryAttempts = 0;
		const putObject = vi.fn<S3Adapter["putObject"]>(async (input) => {
			if (input.key !== "uploads/retry.txt") {
				await blockers.hold(input);
				return;
			}
			retryAttempts += 1;
			await drainReadable(input.body);
			if (retryAttempts === 1) {
				throw new Error("temporary upload failure");
			}
			throw new Error("retry upload should not start after queued cancellation");
		});
		const adapter = makeAdapter({ putObject });
		const queue = new OperationQueue(adapter, makeLogger());

		const failedReport = await queue.startUpload({
			connectionId,
			bucket: "bucket",
			prefix: "uploads/",
			paths: [filePath],
			conflictPolicy: "overwrite",
		});
		await waitForReport(queue, failedReport.id);
		const transfer = queue.transfers[0]!;
		expect(transfer.status).toBe("failed");

		const blockingReport = await queue.startUpload({
			connectionId,
			bucket: "bucket",
			prefix: "uploads/",
			paths: blockers.paths,
			conflictPolicy: "overwrite",
		});
		await waitForCondition(() => blockers.isSaturated());

		const retryReport = await queue.retryTransfer(transfer.id);
		await waitForCondition(() => transfer.status === "queued");
		queue.cancelTransfer(transfer.id);
		const canceledSnapshot = {
			status: transfer.status,
			message: transfer.message,
			completedAt: transfer.completedAt,
		};

		blockers.release();
		await waitForReport(queue, retryReport.id);
		await waitForReport(queue, blockingReport.id);

		expect(canceledSnapshot).toEqual(
			expect.objectContaining({
				status: "canceled",
				message: "Canceled before upload started.",
				completedAt: expect.any(String),
			}),
		);
		expect({
			status: transfer.status,
			message: transfer.message,
			completedAt: transfer.completedAt,
		}).toEqual(canceledSnapshot);
		expect(putObject.mock.calls.filter((call) => call[0].key === "uploads/retry.txt")).toHaveLength(1);
		expect(reportFor(queue, retryReport.id)).toEqual(
			expect.objectContaining({
				status: "canceled",
				canceled: 1,
				failed: 0,
				details: [
					expect.objectContaining({
						key: "uploads/retry.txt",
						status: "canceled",
						message: "Canceled before upload started.",
					}),
				],
			}),
		);
	});
});
