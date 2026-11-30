import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OperationQueueChange } from "./operationQueueRuntime.js";
import {
	bundling,
	connectionId,
	makeAdapter,
	makeLogger,
	makeQueue,
	waitForCondition,
	waitForReport,
} from "./operationQueueTestUtils.js";

describe("OperationQueue change listeners", () => {
	it("unsubscribes change listeners from later queue updates", async () => {
		const adapter = makeAdapter();
		const queue = makeQueue(adapter);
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
		const queue = makeQueue(adapter, { logger });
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

describe("OperationQueue report and transfer state", () => {
	let root: string;

	beforeEach(async () => {
		root = await mkdtemp(join(tmpdir(), "bucky-queue-state-"));
	});

	afterEach(async () => {
		await rm(root, { force: true, recursive: true });
	});

	/** A download queue whose objects hold "hello"; `onGet` runs before each body is returned. */
	function downloadQueue(onGet: (key: string) => Promise<void> | void = () => undefined) {
		const getKeys: string[] = [];
		const send = async (command: { constructor: { name: string }; input: { Key: string } }) => {
			if (command.constructor.name === "HeadObjectCommand") return { ContentLength: 5 };
			getKeys.push(command.input.Key);
			await onGet(command.input.Key);
			return { Body: Readable.from(["hello"]) };
		};
		const queue = makeQueue(makeAdapter(bundling(send)));
		const start = (keys: string[]) =>
			queue.startDownload({
				connectionId,
				bucket: "bucket",
				keys,
				prefixes: [],
				destination: root,
				conflictPolicy: "overwrite",
			});
		return { queue, start, getKeys };
	}

	it("announces summary updates as progress and the settled report as terminal", async () => {
		const { queue, start } = downloadQueue();
		const changes: [OperationQueueChange | undefined, string | undefined][] = [];
		queue.onChange((change) => changes.push([change, queue.reports[0]?.status]));

		await waitForReport(queue, (await start(["file.txt"])).id);

		const terminalIndex = changes.findIndex(([change]) => change === "terminal");
		expect(changes.filter(([change]) => change === "terminal")).toEqual([["terminal", "succeeded"]]);
		expect(changes.slice(0, terminalIndex)).toContainEqual(["progress", "running"]);
		expect(changes.slice(terminalIndex + 1).map(([change]) => change)).not.toContain("progress");
	});

	it("shows a cancel request on the running report and transfer until they settle", async () => {
		const held = Promise.withResolvers<void>();
		const { queue, start, getKeys } = downloadQueue(() => held.promise);
		const report = await start(["file.txt"]);
		try {
			await waitForCondition(() => getKeys.length === 1);

			queue.cancelOperation(report.id);

			expect(queue.reports[0]).toEqual(expect.objectContaining({ status: "canceling", summary: "Cancel requested." }));
			expect(queue.transfers[0]).toEqual(
				expect.objectContaining({ status: "canceling", message: "Cancel requested." }),
			);
		} finally {
			held.resolve();
			await waitForReport(queue, report.id);
		}
		expect(queue.reports[0]).toEqual(expect.objectContaining({ status: "canceled", canceled: 1 }));
		expect(queue.transfers[0]).toEqual(expect.objectContaining({ status: "canceled" }));
	});

	it("leaves settled reports and transfers untouched when cancellation arrives late", async () => {
		const { queue, start } = downloadQueue((key) => {
			if (key === "broken.txt") throw new Error("provider failed");
		});
		const report = await start(["done.txt", "broken.txt"]);
		await waitForReport(queue, report.id);
		expect(queue.transfers.map((transfer) => transfer.status).sort()).toEqual(["failed", "succeeded"]);
		const settled = structuredClone({ reports: queue.reports, transfers: queue.transfers });
		const listener = vi.fn<() => void>();
		queue.onChange(listener);

		for (const transfer of queue.transfers) {
			queue.cancelTransfer(transfer.id);
		}
		expect(listener).not.toHaveBeenCalled();
		queue.cancelOperation(report.id);

		expect({ reports: queue.reports, transfers: queue.transfers }).toEqual(settled);
	});
});
