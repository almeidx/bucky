import { describe, expect, it, vi } from "vitest";
import { OperationQueue } from "./operationQueue.js";
import { connectionId, makeAdapter, makeLogger, waitForReport } from "./operationQueueTestUtils.js";

describe("OperationQueue", () => {
	it("unsubscribes change listeners from later queue updates", async () => {
		const adapter = makeAdapter();
		const queue = new OperationQueue(adapter, makeLogger());
		let calls = 0;
		const unsubscribe = queue.onChange(() => {
			calls += 1;
		});

		const first = await queue.startDelete({
			connectionId,
			bucket: "bucket",
			keys: ["one.txt"],
			prefixes: [],
		});
		await waitForReport(queue, first.id, {
			label: "first delete reaches terminal state before unsubscribe",
		});

		expect(calls).toBeGreaterThan(0);
		unsubscribe();
		const callsAfterUnsubscribe = calls;

		const second = await queue.startDelete({
			connectionId,
			bucket: "bucket",
			keys: ["two.txt"],
			prefixes: [],
		});
		await waitForReport(queue, second.id, {
			label: "second delete reaches terminal state after unsubscribe",
		});

		expect(calls).toBe(callsAfterUnsubscribe);
	});

	it("isolates failing change listeners from later listeners and queue completion", async () => {
		const adapter = makeAdapter();
		const logger = makeLogger();
		const queue = new OperationQueue(adapter, logger);
		const listenerError = new Error("listener failed");
		const laterListener = vi.fn<() => void>();

		queue.onChange(() => {
			throw listenerError;
		});
		queue.onChange(laterListener);

		const report = await queue.startDelete({
			connectionId,
			bucket: "bucket",
			keys: ["one.txt"],
			prefixes: [],
		});
		await waitForReport(queue, report.id, {
			label: "delete reaches terminal state despite throwing listener",
		});

		expect(laterListener).toHaveBeenCalled();
		expect(queue.reports[0]).toEqual(
			expect.objectContaining({
				status: "succeeded",
				succeeded: 1,
			}),
		);
		expect(logger.warn).toHaveBeenCalledWith("Operation queue listener failed", listenerError);
	});
});
