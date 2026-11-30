/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import type { ConnectionId, OperationId, OperationReport } from "../../shared/types.js";
import type { Logger } from "../logging/logger.js";
import { ConnectionOperationLimiter } from "../s3/connectionOperationLimiter.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import { OperationQueue } from "./operationQueue.js";
import { connectionId, makeLogger, waitForCondition, waitForReport } from "./operationQueueTestUtils.js";

function makeAdapter(overrides: Partial<S3Adapter> = {}): S3Adapter {
	return {
		listObjectsRecursive: vi.fn(async function* () {}),
		deleteObjects: vi.fn(async (_connectionId, _bucket, keys: string[]) => keys.map(deletedOutcome)),
		...overrides,
	} as unknown as S3Adapter;
}

const abortOptions = expect.objectContaining({ abortSignal: expect.any(AbortSignal) });

const accessDeniedOutcome = (key: string) => ({
	key,
	status: "failed" as const,
	message: "The provider denied delete.",
	error: {
		category: "access-denied" as const,
		title: "Permission denied",
		message: "The provider denied delete.",
		hint: "Check that the credentials allow s3:DeleteObject for the selected key or prefix.",
	},
});

const deletedOutcome = (key: string) => ({
	key,
	status: "succeeded" as const,
	message: "Delete request completed.",
});

function startDelete(
	queue: OperationQueue,
	input: { keys?: string[]; prefixes?: string[] } = {},
): Promise<{ id: OperationId }> {
	return queue.startDelete({
		connectionId,
		bucket: "bucket",
		keys: input.keys ?? [],
		prefixes: input.prefixes ?? [],
	});
}

describe("operationQueue delete operation", () => {
	it.each([
		{ name: "1,001 explicit keys", keyCount: 1001, prefixKeys: [], batchSizes: [1000, 1] },
		{ name: "2,501 explicit keys", keyCount: 2501, prefixKeys: [], batchSizes: [1000, 1000, 501] },
		{
			name: "2,501 explicit keys and a prefix",
			keyCount: 2501,
			prefixKeys: ["prefix/a.txt"],
			batchSizes: [1000, 1000, 502],
		},
	])("drains every bounded delete batch for $name", async ({ keyCount, prefixKeys, batchSizes }) => {
		const keys = Array.from({ length: keyCount }, (_, index) => `item-${index}.txt`);
		const allKeys = [...keys, ...prefixKeys];
		const deleteStarted = Promise.withResolvers<void>();
		const deleteGate = Promise.withResolvers<void>();
		const adapter = makeAdapter({
			listObjectsRecursive: vi.fn(async function* () {
				for (const key of prefixKeys) {
					yield { key };
				}
			}),
			deleteObjects: vi.fn(async (_connectionId, _bucket, batch: string[]) => {
				deleteStarted.resolve();
				await deleteGate.promise;
				return batch.map(deletedOutcome);
			}),
		});
		const queue = new OperationQueue(adapter, makeLogger());

		const report = await startDelete(queue, {
			keys,
			prefixes: prefixKeys.length > 0 ? ["prefix/"] : [],
		});
		await deleteStarted.promise;

		expect(adapter.deleteObjects).toHaveBeenCalledTimes(1);
		expect(queue.reports[0]?.status).toBe("running");

		deleteGate.resolve();
		await waitForReport(queue, report.id);

		const batches = vi.mocked(adapter.deleteObjects).mock.calls.map((call) => call[2]);
		expect(batches.map((batch) => batch.length)).toEqual(batchSizes);
		expect(batches.flat()).toEqual(allKeys);
		expect(await completeReport(queue)).toEqual(
			expect.objectContaining({
				status: "succeeded",
				itemCount: allKeys.length,
				succeeded: allKeys.length,
				failed: 0,
				canceled: 0,
				details: allKeys.map((key) => expect.objectContaining(deletedOutcome(key))),
			}),
		);
	});

	it("expands prefixes lazily and deletes in batches", async () => {
		const listObjectsRecursive = vi.fn(async function* (
			_connectionId: ConnectionId,
			_bucket: string,
			_prefix: string,
			_options: { abortSignal?: AbortSignal },
		) {
			yield { key: "prefix/a.txt" };
			yield { key: "prefix/b.txt" };
		});
		const adapter = makeAdapter({ listObjectsRecursive });
		const queue = new OperationQueue(adapter, makeLogger());

		const report = await startDelete(queue, { keys: ["root.txt"], prefixes: ["prefix/"] });

		await waitForReport(queue, report.id);

		expect(listObjectsRecursive).toHaveBeenCalledWith(connectionId, "bucket", "prefix/", abortOptions);
		expect(adapter.deleteObjects).toHaveBeenCalledWith(
			connectionId,
			"bucket",
			["root.txt", "prefix/a.txt", "prefix/b.txt"],
			abortOptions,
		);
		expect(queue.reports[0]?.succeeded).toBe(3);
	});

	it("updates recursive delete reports while listing and deleting", async () => {
		const deleteGate = Promise.withResolvers<void>();
		const adapter = makeAdapter({
			listObjectsRecursive: vi.fn(async function* () {
				yield { key: "prefix/a.txt" };
				yield { key: "prefix/b.txt" };
			}),
			deleteObjects: vi.fn(async (_connectionId, _bucket, keys: string[]) => {
				await deleteGate.promise;
				return keys.map(deletedOutcome);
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

		const report = await startDelete(queue, { keys: ["root.txt"], prefixes: ["prefix/"] });

		await waitForCondition(() => summaries.some((summary) => summary.includes("3 object(s) discovered")));
		expect(summaries).toContain("Delete running: 3 object(s) discovered, 0 deleted.");

		deleteGate.resolve();
		await waitForReport(queue, report.id);

		expect(queue.reports[0]?.summary).toContain("3 succeeded");
	});

	it("streams recursive delete batches before enumeration completes", async () => {
		const continueListing = Promise.withResolvers<void>();
		const adapter = makeAdapter({
			listObjectsRecursive: vi.fn(async function* () {
				for (let index = 0; index < 1000; index += 1) {
					yield { key: `prefix/item-${index}.txt` };
				}
				await continueListing.promise;
				yield { key: "prefix/item-1000.txt" };
			}),
			deleteObjects: vi.fn(async (_connectionId, _bucket, keys: string[]) => keys.map(deletedOutcome)),
		});
		const queue = new OperationQueue(adapter, makeLogger());

		const report = await startDelete(queue, { prefixes: ["prefix/"] });

		await waitForCondition(() => vi.mocked(adapter.deleteObjects).mock.calls.length === 1);
		expect(vi.mocked(adapter.deleteObjects).mock.calls[0]?.[2]).toHaveLength(1000);

		continueListing.resolve();
		await waitForReport(queue, report.id);

		expect(vi.mocked(adapter.deleteObjects).mock.calls[1]?.[2]).toEqual(["prefix/item-1000.txt"]);
		expect(queue.reports[0]).toEqual(
			expect.objectContaining({
				succeeded: 1001,
				status: "succeeded",
			}),
		);
	});

	it("rejects malformed delete requests before reports or provider calls", async () => {
		const adapter = makeAdapter();
		const queue = new OperationQueue(adapter, makeLogger());

		await expect(queue.startDelete(undefined)).rejects.toThrow("Delete input must be an object");

		expect(queue.reports).toHaveLength(0);
		expect(adapter.listObjectsRecursive).not.toHaveBeenCalled();
		expect(adapter.deleteObjects).not.toHaveBeenCalled();
	});
});

describe("operationQueue delete cancellation", () => {
	it("stops draining explicit keys when canceled after the first completed batch", async () => {
		const keys = Array.from({ length: 2501 }, (_, index) => `item-${index}.txt`);
		const deleteStarted = Promise.withResolvers<void>();
		const deleteGate = Promise.withResolvers<void>();
		const adapter = makeAdapter({
			deleteObjects: vi.fn(async (_connectionId, _bucket, batch: string[]) => {
				deleteStarted.resolve();
				await deleteGate.promise;
				return batch.map(deletedOutcome);
			}),
		});
		const queue = new OperationQueue(adapter, makeLogger());

		const report = await startDelete(queue, { keys });
		await deleteStarted.promise;
		const unsubscribe = queue.onChange(() => {
			if (queue.reports[0]?.succeeded === 1000) {
				unsubscribe();
				queue.cancelOperation(report.id);
			}
		});

		deleteGate.resolve();
		await waitForReport(queue, report.id);
		unsubscribe();

		expect(adapter.deleteObjects).toHaveBeenCalledExactlyOnceWith(
			connectionId,
			"bucket",
			keys.slice(0, 1000),
			abortOptions,
		);
		expect(await completeReport(queue)).toEqual(
			expect.objectContaining({
				status: "canceled",
				itemCount: 1000,
				succeeded: 1000,
				failed: 0,
				canceled: 0,
				details: keys.slice(0, 1000).map((key) => expect.objectContaining(deletedOutcome(key))),
			}),
		);
	});

	it("does not flush discovered recursive delete keys after cancellation", async () => {
		const firstKeyProcessed = Promise.withResolvers<void>();
		const continueListing = Promise.withResolvers<void>();
		const adapter = makeAdapter({
			listObjectsRecursive: vi.fn(async function* () {
				yield { key: "prefix/a.txt" };
				firstKeyProcessed.resolve();
				await continueListing.promise;
				yield { key: "prefix/b.txt" };
			}),
			deleteObjects: vi.fn(async () => {
				throw new Error("delete should not start after cancellation");
			}),
		});
		const queue = new OperationQueue(adapter, makeLogger());

		const report = await startDelete(queue, { prefixes: ["prefix/"] });

		await firstKeyProcessed.promise;
		queue.cancelOperation(report.id);
		continueListing.resolve();
		await waitForReport(queue, report.id);

		expect(adapter.listObjectsRecursive).toHaveBeenCalledWith(connectionId, "bucket", "prefix/", abortOptions);
		expect(adapter.deleteObjects).not.toHaveBeenCalled();
		expect(queue.reports[0]).toEqual(
			expect.objectContaining({
				status: "canceled",
				details: [],
			}),
		);
	});

	it("stops recursive delete before listing the next prefix after cancellation", async () => {
		let queue: OperationQueue;
		const adapter = makeAdapter({
			listObjectsRecursive: vi.fn(async function* (_connectionId, _bucket, prefix) {
				if (prefix === "second/") {
					throw new Error("second prefix should not be listed after cancellation");
				}
				yield { key: "first/a.txt" };
				const report = queue.reports.find((item) => item.kind === "delete");
				queue.cancelOperation(report!.id);
			}),
			deleteObjects: vi.fn(async () => {
				throw new Error("delete should not start after cancellation");
			}),
		});
		queue = new OperationQueue(adapter, makeLogger());

		const report = await startDelete(queue, { prefixes: ["first/", "second/"] });
		await waitForReport(queue, report.id);

		expect(adapter.listObjectsRecursive).toHaveBeenCalledTimes(1);
		expect(adapter.listObjectsRecursive).toHaveBeenCalledWith(connectionId, "bucket", "first/", abortOptions);
		expect(adapter.deleteObjects).not.toHaveBeenCalled();
		expect(queue.reports[0]).toEqual(
			expect.objectContaining({
				status: "canceled",
				succeeded: 0,
				failed: 0,
				details: [],
			}),
		);
	});

	it("reports recursive delete listing abort errors as canceled after operation cancellation", async () => {
		const continueListing = Promise.withResolvers<void>();
		const warn = vi.fn(async () => undefined);
		const adapter = makeAdapter({
			listObjectsRecursive: vi.fn(
				() =>
					({
						[Symbol.asyncIterator]() {
							return this;
						},
						async next() {
							await continueListing.promise;
							throw new Error("provider observed delete abort");
						},
					}) as AsyncIterableIterator<{ key: string }>,
			) as unknown as S3Adapter["listObjectsRecursive"],
			deleteObjects: vi.fn(async () => {
				throw new Error("delete should not start after listing abort");
			}),
		});
		const queue = new OperationQueue(adapter, { warn } as unknown as Logger);

		const report = await startDelete(queue, { prefixes: ["prefix/"] });

		await waitForCondition(() => queue.reports[0]?.status === "running");
		queue.cancelOperation(report.id);
		continueListing.resolve();
		await waitForReport(queue, report.id);

		expect(queue.reports.find((item) => item.id === report.id)).toEqual(
			expect.objectContaining({
				status: "canceled",
				failed: 0,
				canceled: 0,
				details: [],
				summary: "delete canceled: 0 succeeded, 0 failed, 0 canceled, 0 skipped.",
			}),
		);
		expect(adapter.deleteObjects).not.toHaveBeenCalled();
		expect(warn).not.toHaveBeenCalled();
	});

	it("rolls up per-key canceled outcomes when a delete batch rejects after cancellation", async () => {
		const deleteStarted = Promise.withResolvers<void>();
		let rejectDelete: (error: unknown) => void = () => undefined;
		const adapter = makeAdapter({
			deleteObjects: vi.fn(async () => {
				deleteStarted.resolve();
				return await new Promise<never>((_resolve, reject) => {
					rejectDelete = reject;
				});
			}),
		});
		const queue = new OperationQueue(adapter, makeLogger());

		const report = await startDelete(queue, { keys: ["a.txt", "b.txt"] });

		await deleteStarted.promise;
		queue.cancelOperation(report.id);
		rejectDelete(new Error("provider observed delete abort"));
		await waitForReport(queue, report.id);

		expect(queue.reports[0]).toEqual(
			expect.objectContaining({
				status: "canceled",
				succeeded: 0,
				failed: 0,
				canceled: 2,
			}),
		);
		expect(queue.reports[0]?.summary).toContain("2 canceled");
	});
});

describe("operationQueue delete failure", () => {
	it("preserves per-key failures while draining later explicit delete batches", async () => {
		const keys = Array.from({ length: 2501 }, (_, index) => `item-${index}.txt`);
		const blockedKeys = new Set(["item-0.txt", "item-1000.txt", "item-2500.txt"]);
		const outcome = (key: string) => (blockedKeys.has(key) ? accessDeniedOutcome(key) : deletedOutcome(key));
		const adapter = makeAdapter({
			deleteObjects: vi.fn(async (_connectionId, _bucket, batch: string[]) => batch.map(outcome)),
		});
		const queue = new OperationQueue(adapter, makeLogger());

		const report = await startDelete(queue, { keys });
		await waitForReport(queue, report.id);

		const batches = vi.mocked(adapter.deleteObjects).mock.calls.map((call) => call[2]);
		expect(batches.map((batch) => batch.length)).toEqual([1000, 1000, 501]);
		expect(batches.flat()).toEqual(keys);
		expect(await completeReport(queue)).toEqual(
			expect.objectContaining({
				status: "failed",
				itemCount: 2501,
				succeeded: 2498,
				failed: 3,
				canceled: 0,
				retryable: true,
				details: keys.map((key) => expect.objectContaining(outcome(key))),
			}),
		);
	});

	it("fails recursive delete listing errors without flushing pending keys", async () => {
		const warn = vi.fn(async () => undefined);
		const adapter = makeAdapter({
			listObjectsRecursive: vi.fn(async function* () {
				yield { key: "prefix/a.txt" };
				throw new Error("listing failed");
			}),
			deleteObjects: vi.fn(async () => {
				throw new Error("delete should not start after listing failure");
			}),
		});
		const queue = new OperationQueue(adapter, { warn } as unknown as Logger);

		const report = await startDelete(queue, { prefixes: ["prefix/"] });
		await waitForReport(queue, report.id);

		expect(adapter.deleteObjects).not.toHaveBeenCalled();
		expect(queue.reports.find((item) => item.id === report.id)).toEqual(
			expect.objectContaining({
				status: "failed",
				succeeded: 0,
				failed: 1,
				canceled: 0,
				details: [],
				summary: "listing failed",
			}),
		);
		expect(warn).toHaveBeenCalledWith(
			"Operation failed: delete",
			expect.objectContaining({ message: "listing failed" }),
		);
	});

	it.each([
		{
			name: "a partial S3 batch",
			deleteObjects: vi.fn(async (_connectionId: ConnectionId, _bucket: string, keys: string[]) =>
				keys.map((key) => (key === "blocked.txt" ? accessDeniedOutcome(key) : deletedOutcome(key))),
			),
			keys: ["ok.txt", "blocked.txt"],
			expectedReport: expect.objectContaining({
				status: "failed",
				succeeded: 1,
				failed: 1,
			}),
			expectedSummary: "1 failed",
			expectedDetails: expect.arrayContaining([
				expect.objectContaining({
					key: "blocked.txt",
					status: "failed",
					error: expect.objectContaining({ category: "access-denied" }),
				}),
			]),
		},
		{
			name: "a rejected delete batch",
			deleteObjects: vi.fn(async () => {
				throw {
					name: "AccessDenied",
					message: "Access denied",
					$metadata: { httpStatusCode: 403, requestId: "REQ-DELETE" },
				};
			}),
			keys: ["a.txt", "b.txt"],
			expectedReport: expect.objectContaining({
				status: "failed",
				succeeded: 0,
				failed: 2,
			}),
			expectedSummary: "2 failed",
			expectedDetails: [
				expect.objectContaining({
					key: "a.txt",
					status: "failed",
					error: expect.objectContaining({
						category: "access-denied",
						providerRequestId: "REQ-DELETE",
						hint: expect.stringContaining("s3:DeleteObject"),
					}),
				}),
				expect.objectContaining({
					key: "b.txt",
					status: "failed",
					error: expect.objectContaining({
						category: "access-denied",
						providerRequestId: "REQ-DELETE",
					}),
				}),
			],
		},
	])(
		"records per-key delete failures from $name",
		async ({ deleteObjects, keys, expectedReport, expectedSummary, expectedDetails }) => {
			const adapter = makeAdapter({ deleteObjects: deleteObjects as S3Adapter["deleteObjects"] });
			const queue = new OperationQueue(adapter, makeLogger());

			const report = await startDelete(queue, { keys });

			await waitForReport(queue, report.id);

			expect(queue.reports[0]).toEqual(expectedReport);
			expect(queue.reports[0]?.summary).toContain(expectedSummary);
			expect(queue.reports[0]?.details).toEqual(expectedDetails);
		},
	);
});

describe("operationQueue delete batch details", () => {
	it("maps provider outcomes into operation details under the connection limit", async () => {
		const runLimited = vi.spyOn(ConnectionOperationLimiter.prototype, "run");
		const adapter = makeAdapter({
			deleteObjects: vi.fn(async () => [
				{ key: "a.txt", status: "succeeded" as const, message: "Delete request completed." },
				{ key: "b.txt", status: "failed" as const, message: "Access denied." },
			]),
		});
		const queue = new OperationQueue(adapter, makeLogger());

		try {
			const report = await startDelete(queue, { keys: ["a.txt", "b.txt"] });
			await waitForReport(queue, report.id);

			expect(queue.reports[0]?.details).toEqual([
				{ key: "a.txt", status: "succeeded", message: "Delete request completed." },
				{ key: "b.txt", status: "failed", message: "Access denied.", error: undefined },
			]);
			expect(runLimited.mock.calls.map((call) => call[0])).toEqual([connectionId]);
			expect(adapter.deleteObjects).toHaveBeenCalledWith(connectionId, "bucket", ["a.txt", "b.txt"], abortOptions);
		} finally {
			runLimited.mockRestore();
		}
	});

	it("falls back to successful details when providers omit outcome details", async () => {
		const adapter = makeAdapter({
			deleteObjects: vi.fn(async () => undefined) as unknown as S3Adapter["deleteObjects"],
		});
		const queue = new OperationQueue(adapter, makeLogger());

		const report = await startDelete(queue, { keys: ["a.txt", "b.txt"] });
		await waitForReport(queue, report.id);

		expect(queue.reports[0]?.details).toEqual([
			{ key: "a.txt", status: "succeeded", message: "Delete request completed.", error: undefined },
			{ key: "b.txt", status: "succeeded", message: "Delete request completed.", error: undefined },
		]);
	});

	it("maps rejected batches to failed or canceled details", async () => {
		const failedQueue = new OperationQueue(
			makeAdapter({
				deleteObjects: vi.fn(async () => {
					throw new Error("provider denied");
				}),
			}),
			makeLogger(),
		);
		const failed = await startDelete(failedQueue, { keys: ["blocked.txt"] });
		await waitForReport(failedQueue, failed.id);
		expect(failedQueue.reports[0]?.details).toEqual([
			expect.objectContaining({
				key: "blocked.txt",
				status: "failed",
				message: "provider denied",
			}),
		]);

		const deleteStarted = Promise.withResolvers<void>();
		const rejected = Promise.withResolvers<never>();
		const canceledQueue = new OperationQueue(
			makeAdapter({
				deleteObjects: vi.fn(async () => {
					deleteStarted.resolve();
					return rejected.promise;
				}),
			}),
			makeLogger(),
		);
		const canceled = await startDelete(canceledQueue, { keys: ["blocked.txt"] });
		await deleteStarted.promise;
		canceledQueue.cancelOperation(canceled.id);
		rejected.reject(new Error("request canceled"));
		await waitForReport(canceledQueue, canceled.id);
		expect(canceledQueue.reports[0]?.details).toEqual([
			{
				key: "blocked.txt",
				status: "canceled",
				message: "Canceled before delete batch finished.",
			},
		]);
	});
});

describe("operationQueue delete retry", () => {
	it("retries only failed delete report items", async () => {
		let deleteCalls = 0;
		const adapter = makeAdapter({
			deleteObjects: vi.fn(async (_connectionId, _bucket, keys: string[]) => {
				deleteCalls += 1;
				return keys.map((key) =>
					key === "blocked.txt" && deleteCalls === 1 ? accessDeniedOutcome(key) : deletedOutcome(key),
				);
			}),
		});
		const queue = new OperationQueue(adapter, makeLogger());

		const report = await startDelete(queue, { keys: ["ok.txt", "blocked.txt"] });
		await waitForReport(queue, report.id);
		expect(queue.reports[0]).toEqual(expect.objectContaining({ retryable: true }));

		const retryReport = await queue.retryOperation(report.id);
		await waitForReport(queue, retryReport.id);

		expect(adapter.deleteObjects).toHaveBeenNthCalledWith(2, connectionId, "bucket", ["blocked.txt"], abortOptions);
		expect(queue.reports[0]).toEqual(
			expect.objectContaining({
				kind: "delete",
				status: "succeeded",
				succeeded: 1,
				failed: 0,
			}),
		);
		expect(queue.reports[0]).toEqual(expect.not.objectContaining({ retryable: true }));
		await expect(queue.retryOperation(report.id)).rejects.toThrow("Operation report cannot be retried.");
		expect(adapter.deleteObjects).toHaveBeenCalledTimes(2);
	});

	it.each([
		{
			name: "an unknown report id",
			prepare: async () => "op_missing" as OperationId,
			expectedMessage: "Operation report cannot be retried.",
		},
		{
			name: "a succeeded report",
			prepare: async (queue: OperationQueue) => {
				const report = await startDelete(queue, { keys: ["ok.txt"] });
				await waitForReport(queue, report.id);
				return report.id;
			},
			expectedMessage: "Only failed operation reports can be retried.",
		},
		{
			name: "a report that is no longer retryable",
			prepare: async (queue: OperationQueue) => {
				const failed = await startFailedDeleteReport(queue);
				delete failed.retryable;
				return failed.id;
			},
			expectedMessage: "Operation report is no longer retryable.",
		},
		{
			name: "a report without failed items",
			prepare: async (queue: OperationQueue) => {
				const failed = await startFailedDeleteReport(queue);
				failed.details = failed.details.map((detail) => ({
					...detail,
					status: "succeeded" as const,
				}));
				failed.failed = 0;
				failed.succeeded = failed.details.length;
				return failed.id;
			},
			expectedMessage: "Operation report has no failed items to retry.",
		},
	])(
		"rejects delete retry requests for $name before starting provider writes",
		async ({ prepare, expectedMessage }) => {
			const adapter = makeAdapter({
				deleteObjects: vi.fn(async (_connectionId, _bucket, keys: string[]) =>
					keys.map((key) =>
						key === "blocked.txt"
							? { key, status: "failed" as const, message: "The provider denied delete." }
							: deletedOutcome(key),
					),
				),
			});
			const queue = new OperationQueue(adapter, makeLogger());

			const reportId = await prepare(queue);
			const deleteCallCount = vi.mocked(adapter.deleteObjects).mock.calls.length;

			await expect(queue.retryOperation(reportId)).rejects.toThrow(expectedMessage);
			expect(adapter.deleteObjects).toHaveBeenCalledTimes(deleteCallCount);
		},
	);
});

async function startFailedDeleteReport(queue: OperationQueue) {
	const report = await startDelete(queue, { keys: ["blocked.txt"] });
	await waitForReport(queue, report.id);
	const failed = queue.reports.find((item) => item.id === report.id);
	expect(failed).toEqual(expect.objectContaining({ status: "failed", retryable: true }));
	return failed!;
}

async function completeReport(queue: OperationQueue): Promise<OperationReport> {
	const report = queue.reports[0]!;
	const details: OperationReport["details"] = [];
	for await (const detail of queue.reportDetails(report.id)) details.push(detail);
	return { ...report, details };
}
