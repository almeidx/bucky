import { describe, expect, it, vi } from "vitest";
import { isTerminalOperationStatus } from "../../shared/guards.js";
import type {
	OperationId,
	OperationReport,
	OperationStatus,
	TransferId,
	TransferItem,
	TransferStatus,
} from "../../shared/types.js";
import { markTransferCanceled, OperationQueueRuntime, type OperationQueueChange } from "./operationQueueRuntime.js";
import { connectionId, makeLogger, makeQueueOptions } from "./operationQueueTestUtils.js";

function makeRuntime() {
	const logger = makeLogger();
	const runtime = new OperationQueueRuntime(makeQueueOptions(undefined, { logger }));
	const listener = vi.fn<(change?: OperationQueueChange) => void>();
	return { runtime, logger, listener };
}

function makeReport(
	status: OperationStatus,
	summary: string,
	overrides: Partial<OperationReport> = {},
): OperationReport {
	return {
		id: `op_${status}` as OperationId,
		kind: "download",
		status,
		createdAt: "2026-07-01T00:00:00.000Z",
		updatedAt: "2026-07-01T00:00:00.000Z",
		summary,
		itemCount: 0,
		succeeded: 0,
		failed: 0,
		canceled: 0,
		details: [],
		...overrides,
	};
}

function makeTransfer(
	status: TransferStatus,
	operationId: OperationId,
	key: string,
	overrides: Partial<TransferItem> = {},
): TransferItem {
	return {
		id: `transfer_${status}_${key}` as TransferId,
		operationId,
		kind: "download",
		status,
		connectionId,
		bucket: "bucket",
		key,
		bytesDone: 0,
		attempts: 1,
		message: "Queued.",
		...overrides,
	};
}

function snapshotReport(report: OperationReport): object {
	return {
		status: report.status,
		summary: report.summary,
		updatedAt: report.updatedAt,
		itemCount: report.itemCount,
		succeeded: report.succeeded,
		failed: report.failed,
		canceled: report.canceled,
	};
}

function snapshotTransfer(transfer: TransferItem): object {
	return {
		id: transfer.id,
		status: transfer.status,
		message: transfer.message,
		completedAt: transfer.completedAt,
		destination: transfer.destination,
		bytesDone: transfer.bytesDone,
		attempts: transfer.attempts,
	};
}

describe("operation queue runtime reports and transfers", () => {
	it("creates queued reports and transfers with stable defaults", () => {
		const { runtime } = makeRuntime();
		const report = runtime.createReport("download", "Download queued.");
		const transfer = runtime.createTransfer(report.id, "download", connectionId, "bucket", "file.txt");

		expect(report).toEqual(
			expect.objectContaining({
				kind: "download",
				status: "queued",
				summary: "Download queued.",
				itemCount: 0,
				succeeded: 0,
				failed: 0,
				canceled: 0,
				details: [],
			}),
		);
		expect(transfer).toEqual(
			expect.objectContaining({
				operationId: report.id,
				kind: "download",
				status: "queued",
				connectionId: "conn",
				bucket: "bucket",
				key: "file.txt",
				bytesDone: 0,
				attempts: 0,
				message: "Queued.",
			}),
		);
		expect(runtime.reports).toEqual([report]);
		expect(runtime.transfers).toEqual([transfer]);
	});

	it("updates running reports while preserving terminal summaries", () => {
		const { runtime } = makeRuntime();
		const report = runtime.createReport("upload", "Upload queued.");

		runtime.markReportRunning(report);
		expect(report.status).toBe("running");
		runtime.updateReportSummary(report, "Upload running.");
		expect(report.summary).toBe("Upload running.");

		runtime.finishReport(report);
		const terminalSummary = report.summary;
		runtime.updateReportSummary(report, "late progress");
		expect(report.summary).toBe(terminalSummary);
	});

	it("counts report details and marks retryable failed reports only when context exists", () => {
		const { runtime } = makeRuntime();
		const input = { connectionId, bucket: "bucket", keys: ["ok.txt", "bad.txt"], prefixes: [] };
		const report = runtime.createReport("delete", "Delete queued.");
		runtime.operationContexts.set(report.id, { kind: "delete", input });

		runtime.addReportDetail(report, { key: "ok.txt", status: "succeeded", message: "Done." });
		runtime.addReportDetail(report, { key: "bad.txt", status: "failed", message: "Failed." });
		runtime.finishReport(report);

		expect(report).toEqual(
			expect.objectContaining({
				status: "failed",
				itemCount: 2,
				succeeded: 1,
				failed: 1,
				canceled: 0,
				retryable: true,
			}),
		);

		const noRetryReport = runtime.createReport("delete", "Delete queued.");
		runtime.addReportDetail(noRetryReport, { key: "bad.txt", status: "failed", message: "Failed." });
		runtime.finishReport(noRetryReport);
		expect(noRetryReport).not.toHaveProperty("retryable");
	});

	it("normalizes failed reports and preserves retryability from failed details", () => {
		const { runtime, logger } = makeRuntime();
		const report = runtime.createReport("metadata-rewrite", "Metadata rewrite queued.");
		runtime.operationContexts.set(report.id, {
			kind: "metadata-rewrite",
			input: { connectionId, bucket: "bucket", key: "bad.txt", userMetadata: {} },
		});
		runtime.addReportDetail(report, { key: "bad.txt", status: "failed", message: "Failed." });

		runtime.failReport(report, new Error("provider denied"), { countFailure: false });

		expect(logger.warn).toHaveBeenCalledWith(
			"Operation failed: metadata-rewrite",
			expect.objectContaining({ message: "provider denied" }),
		);
		expect(report).toEqual(
			expect.objectContaining({
				status: "failed",
				failed: 1,
				summary: "provider denied",
				retryable: true,
			}),
		);
	});

	it("marks non-terminal transfers canceled without rewriting terminal transfers", () => {
		const transfer = makeTransfer("running", "op_1" as OperationId, "file.txt");
		markTransferCanceled(transfer, "Canceled before download started.");
		expect(transfer).toEqual(
			expect.objectContaining({
				status: "canceled",
				message: "Canceled before download started.",
				completedAt: expect.any(String),
			}),
		);

		const terminal = makeTransfer("succeeded", "op_1" as OperationId, "file.txt", {
			message: "Download complete.",
		});
		markTransferCanceled(terminal, "late cancel");
		expect(terminal).toEqual(expect.objectContaining({ status: "succeeded", message: "Download complete." }));
		expect(terminal.completedAt).toBeUndefined();
	});

	it("derives progress totals per operation and leaves the total unknown until every size is known", () => {
		const { runtime } = makeRuntime();
		const report = runtime.createReport("download", "Download queued.");
		const other = runtime.createReport("download", "Download queued.");
		const first = runtime.createTransfer(report.id, "download", connectionId, "bucket", "first.txt");
		const second = runtime.createTransfer(report.id, "download", connectionId, "bucket", "second.txt");
		const unrelated = runtime.createTransfer(other.id, "download", connectionId, "bucket", "other.txt");
		Object.assign(first, { status: "running", bytesDone: 3, bytesTotal: 5 });
		Object.assign(second, { status: "running", bytesDone: 2 });
		Object.assign(unrelated, { status: "running", bytesDone: 100, bytesTotal: 100 });

		expect(runtime.transferByteProgress(report.id, "download")).toEqual({ done: 5, total: undefined });

		second.bytesTotal = 7;
		expect(runtime.transferByteProgress(report.id, "download")).toEqual({ done: 5, total: 12 });
	});

	it("records settled transfers as details and counts unfinished ones as failed", () => {
		const { runtime } = makeRuntime();
		const report = runtime.createReport("download", "Download queued.");
		const statuses: TransferStatus[] = ["succeeded", "skipped", "canceled", "failed", "running"];

		for (const status of statuses) {
			runtime.addTransferDetail(report, makeTransfer(status, report.id, `${status}.txt`, { message: status }));
		}

		expect(report.details.map((detail) => [detail.key, detail.status, detail.message])).toEqual([
			["succeeded.txt", "succeeded", "succeeded"],
			["skipped.txt", "skipped", "skipped"],
			["canceled.txt", "canceled", "canceled"],
			["failed.txt", "failed", "failed"],
			["running.txt", "failed", "running"],
		]);
	});

	it.each([
		{ status: "succeeded" as OperationStatus, terminal: true },
		{ status: "failed" as OperationStatus, terminal: true },
		{ status: "canceled" as OperationStatus, terminal: true },
		{ status: "skipped" as OperationStatus, terminal: true },
		{ status: "running" as OperationStatus, terminal: false },
	])("reports $status as terminal: $terminal", ({ status, terminal }) => {
		expect(isTerminalOperationStatus(status)).toBe(terminal);
	});

	it("limits work per connection and stops canceling a transfer once its controller is unregistered", async () => {
		const { runtime } = makeRuntime();
		const report = runtime.createReport("download", "Download queued.");
		const transfer = runtime.createTransfer(report.id, "download", connectionId, "bucket", "logs/app.log");
		const first = new AbortController();
		const second = new AbortController();

		await expect(runtime.runLimited(connectionId, async () => "limited")).resolves.toBe("limited");
		runtime.setAbortController(transfer.id, first);
		runtime.cancelTransfer(transfer.id);
		runtime.setAbortController(transfer.id, second);
		runtime.deleteAbortController(transfer.id);
		runtime.cancelTransfer(transfer.id);

		expect(first.signal.aborted).toBe(true);
		expect(second.signal.aborted).toBe(false);
	});
});

describe("operation queue runtime cancellation", () => {
	it("moves non-terminal operation reports and transfers into cancellation state", () => {
		const { runtime, listener } = makeRuntime();
		const report = runtime.createReport("download", "Download queued.");
		runtime.markReportRunning(report);
		const operationSignal = runtime.operationSignal(report);
		const queuedTransfer = runtime.createTransfer(report.id, "download", connectionId, "bucket", "queued.txt");
		const runningTransfer = runtime.createTransfer(report.id, "download", connectionId, "bucket", "running.txt");
		runningTransfer.status = "running";
		const queuedController = new AbortController();
		const runningController = new AbortController();
		runtime.setAbortController(queuedTransfer.id, queuedController);
		runtime.setAbortController(runningTransfer.id, runningController);
		runtime.onChange(listener);

		runtime.cancelOperation(report.id);

		expect(operationSignal.aborted).toBe(true);
		expect(queuedController.signal.aborted).toBe(true);
		expect(runningController.signal.aborted).toBe(true);
		expect(report).toEqual(
			expect.objectContaining({
				status: "canceling",
				summary: "Cancel requested.",
			}),
		);
		expect(queuedTransfer).toEqual(
			expect.objectContaining({
				status: "canceled",
				message: "Canceled before download started.",
				completedAt: expect.any(String),
			}),
		);
		expect(runningTransfer).toEqual(
			expect.objectContaining({
				status: "canceling",
				message: "Cancel requested.",
			}),
		);
		expect(listener).toHaveBeenCalled();
	});

	it.each([
		{ kind: "download" as const, message: "Canceled before download started." },
		{ kind: "upload" as const, message: "Canceled before upload started." },
	])("explains a queued $kind canceled before it started", ({ kind, message }) => {
		const { runtime } = makeRuntime();
		const report = runtime.createReport(kind, "Queued.");
		const transfer = runtime.createTransfer(report.id, kind, connectionId, "bucket", "file.txt");

		runtime.cancelTransfer(transfer.id);

		expect(transfer).toEqual(expect.objectContaining({ status: "canceled", message }));
	});

	it("preserves terminal operation reports when cancellation arrives late", () => {
		const { runtime } = makeRuntime();
		const terminalReports = [
			makeReport("succeeded", "download finished: 1 succeeded, 0 failed, 0 canceled, 0 skipped.", {
				succeeded: 1,
			}),
			makeReport("failed", "provider failed", { failed: 1 }),
			makeReport("canceled", "download canceled: 0 succeeded, 0 failed, 1 canceled, 0 skipped.", {
				canceled: 1,
			}),
			makeReport("skipped", "download finished: 0 succeeded, 0 failed, 0 canceled, 1 skipped."),
		];
		const snapshots = terminalReports.map(snapshotReport);
		runtime.reports.push(...terminalReports);

		for (const report of terminalReports) {
			runtime.cancelOperation(report.id);
		}

		expect(terminalReports.map(snapshotReport)).toEqual(snapshots);
	});

	it("preserves terminal transfers when cancellation arrives late", () => {
		const { runtime, listener } = makeRuntime();
		const terminalTransfers = [
			makeTransfer("succeeded", "op_1" as OperationId, "success.txt", {
				bytesDone: 5,
				completedAt: "2026-07-01T00:00:00.000Z",
				destination: "/tmp/success.txt",
				message: "Download complete.",
			}),
			makeTransfer("failed", "op_1" as OperationId, "broken.txt", {
				completedAt: "2026-07-01T00:00:01.000Z",
				message: "Download failed.",
			}),
			makeTransfer("canceled", "op_1" as OperationId, "canceled.txt", {
				completedAt: "2026-07-01T00:00:02.000Z",
				message: "Canceled.",
			}),
			makeTransfer("skipped", "op_1" as OperationId, "skip.txt", {
				completedAt: "2026-07-01T00:00:03.000Z",
				message: "Skipped.",
			}),
		];
		const snapshots = terminalTransfers.map(snapshotTransfer);
		runtime.transfers.push(...terminalTransfers);
		runtime.onChange(listener);

		for (const transfer of terminalTransfers) {
			runtime.cancelTransfer(transfer.id);
		}

		expect(terminalTransfers.map(snapshotTransfer)).toEqual(snapshots);
		expect(listener).not.toHaveBeenCalled();
	});

	it("does not emit when a late summary update targets a terminal report", () => {
		const { runtime, listener } = makeRuntime();
		const report = makeReport("failed", "provider failed", { failed: 1 });
		runtime.reports.push(report);
		runtime.onChange(listener);
		const snapshot = snapshotReport(report);

		runtime.updateReportSummary(report, "Late progress update.");

		expect(snapshotReport(report)).toEqual(snapshot);
		expect(listener).not.toHaveBeenCalled();
	});

	it("emits when a progress summary updates a non-terminal report", () => {
		const { runtime, listener } = makeRuntime();
		const report = makeReport("running", "Download running.");
		runtime.reports.push(report);
		runtime.onChange(listener);

		runtime.updateReportSummary(report, "Downloading 3 of 5 bytes.");

		expect(report.summary).toBe("Downloading 3 of 5 bytes.");
		expect(listener).toHaveBeenCalledExactlyOnceWith("progress");
	});
});
