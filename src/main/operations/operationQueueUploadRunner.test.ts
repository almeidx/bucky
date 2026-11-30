import { getEventListeners } from "node:events";
import type * as fs from "node:fs";
import { createReadStream, type ReadStream } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { S3Adapter } from "../s3/s3Adapter.js";
import {
	connectionId,
	drainReadable,
	makeAdapter,
	makeQueue,
	waitForCondition,
	waitForReport,
} from "./operationQueueTestUtils.js";

// Lets a test hand the runner a source stream whose data, errors and teardown it controls.
vi.mock("node:fs", async (importOriginal) => {
	const original = await importOriginal<typeof fs>();
	return {
		...original,
		createReadStream: vi.fn<typeof createReadStream>(original.createReadStream),
	};
});

type PutObject = S3Adapter["putObject"];
type PutObjectInput = Parameters<PutObject>[0];

let root: string;

beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), "bucky-upload-runner-"));
});

afterEach(async () => {
	await rm(root, { force: true, recursive: true });
});

/** Uploads one local file of `size` bytes; `source` replaces the stream the runner reads it through. */
async function startUpload(putObject: PutObject, options: { size?: number; source?: Readable } = {}) {
	const path = join(root, "file.txt");
	await writeFile(path, Buffer.alloc(options.size ?? 10));
	if (options.source) {
		vi.mocked(createReadStream).mockReturnValueOnce(options.source as ReadStream);
	}
	const queue = makeQueue(makeAdapter({ putObject }));
	const report = await queue.startUpload({
		connectionId,
		bucket: "bucket",
		prefix: "uploads/",
		paths: [path],
		conflictPolicy: "overwrite",
	});
	return {
		queue,
		settled: () => waitForReport(queue, report.id),
		cancel(target: "operation" | "transfer"): void {
			if (target === "operation") {
				queue.cancelOperation(report.id);
			} else {
				queue.cancelTransfer(queue.transfers[0]!.id);
			}
		},
	};
}

/** A provider write that reports its input and stays pending until the test settles it. */
function pendingPutObject() {
	const started = Promise.withResolvers<PutObjectInput>();
	const provider = Promise.withResolvers<void>();
	const putObject = vi.fn<PutObject>(async (input) => {
		started.resolve(input);
		await provider.promise;
	});
	return { putObject, started: started.promise, provider };
}

describe("a single upload transfer", () => {
	it.each([0, 5, 2 * 1024 * 1024])("uploads a %i-byte file stream and closes it", async (size) => {
		const putObject = vi.fn<PutObject>(async (input) => {
			await drainReadable(input.body);
		});

		const { queue, settled } = await startUpload(putObject, { size });
		await settled();

		expect(putObject).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({
				connectionId,
				bucket: "bucket",
				key: "uploads/file.txt",
				size,
				abortSignal: expect.any(AbortSignal),
			}),
		);
		expect(putObject.mock.calls[0]![0].body.destroyed).toBe(true);
		expect(queue.transfers[0]!).toEqual(
			expect.objectContaining({
				status: "succeeded",
				bytesDone: size,
				bytesTotal: size,
				attempts: 1,
				message: "Upload complete.",
				startedAt: expect.any(String),
				completedAt: expect.any(String),
			}),
		);
	});
});

describe("upload stream lifecycle", () => {
	it.each([
		{ bytes: 0, cancel: undefined },
		{ bytes: 3, cancel: undefined },
		{ bytes: 3, cancel: "operation" as const },
		{ bytes: 3, cancel: "transfer" as const },
	])(
		"preserves a source failure after $bytes bytes with $cancel cancellation during provider cleanup",
		async ({ bytes, cancel }) => {
			const combinedSignals = vi.spyOn(AbortSignal, "any");
			const source = new Readable({ read() {} });
			const sourceError = Object.assign(new Error("local read failed"), { code: "EIO" });
			const { putObject, started, provider } = pendingPutObject();
			const upload = await startUpload(putObject, { source });
			const input = await started;
			const transfer = upload.queue.transfers[0]!;
			const sourceErrorObservers = getEventListeners(source, "error").filter((listener) =>
				getEventListeners(input.body, "error").includes(listener),
			);
			try {
				if (bytes) {
					source.push(Buffer.alloc(bytes));
					await waitForCondition(() => transfer.bytesDone === bytes);
				}
				source.destroy(sourceError);
				await waitForCondition(() => input.abortSignal!.aborted, { timeoutMs: 500 });
				// The transfer stays open until the provider request has closed too.
				expect(transfer.status).toBe("running");
				if (cancel) {
					upload.cancel(cancel);
				}
				provider.reject(Object.assign(new Error("request aborted"), { name: "AbortError" }));
				await upload.settled();

				expect(transfer).toEqual(
					expect.objectContaining({
						status: "failed",
						bytesDone: bytes,
						completedAt: expect.any(String),
						error: expect.objectContaining({ category: "unknown", message: "local read failed" }),
					}),
				);
				expect(upload.queue.reports[0]).toEqual(expect.objectContaining({ status: "failed", failed: 1, canceled: 0 }));
				expect(source.destroyed).toBe(true);
				expect(input.body.destroyed).toBe(true);
				expect(sourceErrorObservers).not.toHaveLength(0);
				for (const listener of sourceErrorObservers) {
					expect(getEventListeners(source, "error")).not.toContain(listener);
					expect(getEventListeners(input.body, "error")).not.toContain(listener);
				}
				expect(getEventListeners(input.abortSignal!, "abort")).toHaveLength(0);
				expect(combinedSignals.mock.results).not.toHaveLength(0);
				for (const result of combinedSignals.mock.results) {
					expect(getEventListeners(result.value, "abort")).toHaveLength(0);
				}
			} finally {
				provider.reject(new Error("test cleanup"));
				source.destroy();
				input.body.destroy();
				await upload.settled();
				combinedSignals.mockRestore();
			}
		},
	);

	it("preserves the source error when provider rejection overtakes pipeline cleanup", async () => {
		const source = new Readable({ read() {} });
		const started = Promise.withResolvers<PutObjectInput>();
		const provider = Promise.withResolvers<void>();
		const cleanupStarted = Promise.withResolvers<void>();
		const cleanup = Promise.withResolvers<void>();
		const putObject = vi.fn<PutObject>(async (input) => {
			vi.spyOn(input.body, "_destroy").mockImplementation((error, callback) => {
				cleanupStarted.resolve();
				void cleanup.promise.then(() => callback(error));
			});
			started.resolve(input);
			await provider.promise;
		});
		const upload = await startUpload(putObject, { source });
		const input = await started.promise;
		try {
			source.destroy(new Error("initiating source failure"));
			await cleanupStarted.promise;
			provider.reject(new Error("later provider failure"));
			await waitForCondition(() => input.abortSignal!.aborted, { timeoutMs: 500 });
			upload.cancel("operation");
			cleanup.resolve();
			await upload.settled();

			expect(upload.queue.transfers[0]!).toEqual(
				expect.objectContaining({
					status: "failed",
					error: expect.objectContaining({
						category: "unknown",
						message: "initiating source failure",
					}),
				}),
			);
			expect(source.destroyed).toBe(true);
			expect(input.body.destroyed).toBe(true);
		} finally {
			provider.resolve();
			cleanup.resolve();
			source.destroy();
			input.body.destroy();
			await upload.settled();
		}
	});

	it("closes local streams when the provider rejects without consuming the body", async () => {
		const source = new Readable({ read() {} });
		const putObject = vi.fn<PutObject>(async () => {
			throw Object.assign(new Error("provider unavailable"), {
				$metadata: { httpStatusCode: 503, requestId: "upload-request" },
			});
		});
		try {
			const upload = await startUpload(putObject, { source });
			await upload.settled();

			expect(source.destroyed).toBe(true);
			expect(putObject.mock.calls[0]![0].body.destroyed).toBe(true);
			expect(upload.queue.transfers[0]!).toEqual(
				expect.objectContaining({
					status: "failed",
					bytesDone: 0,
					error: expect.objectContaining({
						category: "throttling",
						httpStatus: 503,
						providerRequestId: "upload-request",
					}),
				}),
			);
		} finally {
			source.destroy();
			putObject.mock.calls[0]?.[0].body.destroy();
		}
	});

	it.each([
		{ cancel: "operation" as const, name: "Error" },
		{ cancel: "transfer" as const, name: "Error" },
		{ cancel: undefined, name: "AbortError" },
	])("preserves a provider $name with $cancel cancellation during stream cleanup", async ({ cancel, name }) => {
		const cleanupStarted = Promise.withResolvers<void>();
		const cleanup = Promise.withResolvers<void>();
		const source = new Readable({
			read() {},
			destroy(_error, callback) {
				cleanupStarted.resolve();
				void cleanup.promise.then(() => callback(new Error("stream cleanup failed")));
			},
		});
		const putObject = vi.fn<PutObject>(async () => {
			throw Object.assign(new Error("provider unavailable"), {
				name,
				$metadata: { httpStatusCode: 503, requestId: "original-upload-request" },
			});
		});
		const upload = await startUpload(putObject, { source });
		try {
			await cleanupStarted.promise;
			const transfer = upload.queue.transfers[0]!;
			expect(transfer.status).toBe("running");
			if (cancel) {
				upload.cancel(cancel);
			}
			cleanup.resolve();
			await upload.settled();

			expect(transfer).toEqual(
				expect.objectContaining({
					status: "failed",
					error: expect.objectContaining({
						category: "throttling",
						message: "The provider is slowing requests down.",
						httpStatus: 503,
						providerRequestId: "original-upload-request",
						redactedDetail: expect.stringContaining("provider unavailable"),
					}),
				}),
			);
			expect(source.destroyed).toBe(true);
			expect(putObject.mock.calls[0]![0].body.destroyed).toBe(true);
		} finally {
			cleanup.resolve();
			source.destroy();
			await upload.settled();
		}
	});

	it.each([
		{ target: "operation" as const, providerFails: false },
		{ target: "transfer" as const, providerFails: false },
		{ target: "operation" as const, providerFails: true },
		{ target: "transfer" as const, providerFails: true },
	])(
		"keeps $target cancellation first when the provider later fails=$providerFails",
		async ({ target, providerFails }) => {
			const source = new Readable({ read() {} });
			const { putObject, started, provider } = pendingPutObject();
			const upload = await startUpload(putObject, { source });
			const input = await started;
			const transfer = upload.queue.transfers[0]!;
			try {
				source.push(Buffer.from("abc"));
				await waitForCondition(() => transfer.bytesDone === 3);
				upload.cancel(target);
				await waitForCondition(() => input.abortSignal!.aborted, { timeoutMs: 500 });
				if (providerFails) {
					provider.reject(new Error("provider failed after cancellation"));
				} else {
					// A provider that acknowledges cancellation by resolving cannot mark this successful.
					provider.resolve();
				}
				await upload.settled();

				expect(transfer).toEqual(
					expect.objectContaining({
						status: "canceled",
						bytesDone: 3,
						completedAt: expect.any(String),
					}),
				);
				expect(transfer.error).toBeUndefined();
				expect(upload.queue.reports[0]).toEqual(
					expect.objectContaining({ status: "canceled", canceled: 1, failed: 0 }),
				);
				expect(source.destroyed).toBe(true);
				expect(input.body.destroyed).toBe(true);
				expect(getEventListeners(input.abortSignal!, "abort")).toHaveLength(0);
			} finally {
				provider.resolve();
				source.destroy();
				input.body.destroy();
				await upload.settled();
			}
		},
	);
});
