import { mkdir, mkdtemp, open, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { OperationDetail, UploadRequest } from "../../shared/types.js";
import { OperationReportArchive } from "../reports/operationReportArchive.js";
import { normalizeOperationReport } from "../reports/reportPersistenceNormalization.js";
import { partialFileIdentity } from "../storage/ownedPartialFile.js";
import { OperationQueue } from "./operationQueue.js";
import { OperationQueueRuntime } from "./operationQueueRuntime.js";
import { connectionId, makeAdapter, makeLogger, waitForCondition, waitForReport } from "./operationQueueTestUtils.js";

const roots: string[] = [];
afterEach(async () => {
	for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

async function harness(blockedHistory = false) {
	const root = await mkdtemp(join(tmpdir(), "bucky-scale-"));
	roots.push(root);
	const archive = new OperationReportArchive(join(root, "reports"));
	const historyDirectory = blockedHistory ? join(root, "blocked-history") : root;
	if (blockedHistory) await writeFile(historyDirectory, "Cannot create a directory here");
	const runtime = new OperationQueueRuntime({
		adapter: makeAdapter(),
		logger: makeLogger(),
		reportArchive: archive,
		historyDirectory,
	});
	return { root, archive, historyDirectory, runtime };
}

describe("operation queue resource bounds", () => {
	it("bounds terminal transfers and details while incrementally counting 5,000 results", async () => {
		const { runtime } = await harness();
		const report = runtime.createReport("upload", "Scale upload");
		runtime.markReportRunning(report);
		const request: UploadRequest = {
			connectionId,
			bucket: "bucket",
			prefix: "",
			paths: [],
			conflictPolicy: "overwrite",
		};
		const retryContext = runtime.history.uploadRetryContext(report.id, request);
		runtime.operationContexts.set(report.id, retryContext);
		const statuses = ["succeeded", "failed", "canceled", "skipped"] as const;
		for (let index = 0; index < 5_000; index += 1) {
			const transfer = runtime.createTransfer(report.id, "upload", connectionId, "bucket", `key-${index}`);
			runtime.uploadContexts.set(transfer.id, {
				request,
				item: { key: transfer.key, path: "/fixture", size: 10 },
			});
			runtime.setAbortController(transfer.id, new AbortController());
			transfer.bytesDone = 5;
			transfer.bytesTotal = 10;
			transfer.status = statuses[index % 4]!;
			runtime.deleteAbortController(transfer.id);
			runtime.addReportDetail(report, {
				key: transfer.key,
				status: transfer.status,
				message: "Result",
			});
			expect(runtime.transfers.length).toBeLessThanOrEqual(200);
			expect(runtime.uploadContexts.size).toBeLessThanOrEqual(200);
			expect(report.details.length).toBeLessThanOrEqual(20);
		}
		expect(runtime.transferByteProgress(report.id, "upload")).toEqual({ done: 25_000, total: 50_000 });
		// Old rows are no longer consulted to calculate byte progress.
		const reads = vi.fn<() => number>(() => {
			throw new Error("Historical scan");
		});
		Object.defineProperty(runtime.transfers.at(-1)!, "bytesDone", { get: reads });
		expect(runtime.transferByteProgress(report.id, "upload")).toEqual({ done: 25_000, total: 50_000 });
		expect(reads).not.toHaveBeenCalled();
		runtime.finishReport(report);
		expect(report).toMatchObject({
			itemCount: 5_000,
			succeeded: 1_250,
			failed: 1_250,
			canceled: 1_250,
			status: "failed",
			retryable: true,
			detailsArchived: true,
		});
		expect(report.summary).toContain("1250 skipped");
		const normalized = normalizeOperationReport(report, { preserveRetryable: true });
		expect(normalized).toMatchObject({
			itemCount: 5_000,
			failed: 1_250,
			retryable: true,
			detailsArchived: true,
		});
		let count = 0;
		for await (const detail of runtime.reportDetails(report.id)) {
			expect(detail.key).toBe(`key-${count++}`);
		}
		expect(count).toBe(5_000);
	});

	it("keeps active and canceling transfers, caps reports, and retains the latest completion", async () => {
		const { runtime } = await harness();
		const activeReport = runtime.createReport("download", "Still running");
		const active = runtime.createTransfer(activeReport.id, "download", connectionId, "bucket", "active");
		active.status = "running";
		const canceling = runtime.createTransfer(activeReport.id, "download", connectionId, "bucket", "canceling");
		canceling.status = "canceling";
		for (let index = 0; index < 250; index += 1) {
			const report = runtime.createReport("upload", "Done");
			const transfer = runtime.createTransfer(report.id, "upload", connectionId, "bucket", String(index));
			transfer.status = "succeeded";
			runtime.addReportDetail(report, { key: String(index), status: "succeeded", message: "Done" });
			runtime.finishReport(report);
			expect(runtime.reports.length).toBeLessThanOrEqual(21);
		}
		expect(runtime.transfers).toHaveLength(202);
		expect(runtime.transfers).toContain(active);
		expect(runtime.transfers).toContain(canceling);
		active.status = "succeeded";
		canceling.status = "canceled";
		runtime.finishReport(activeReport);
		expect(runtime.reports).toHaveLength(20);
		expect(runtime.reports[0]).toBe(activeReport);
	});

	it("spools failed-upload retries to disk and keeps exact keys", async () => {
		const { runtime } = await harness();
		const report = runtime.createReport("upload", "Failing uploads");
		const request: UploadRequest = {
			connectionId,
			bucket: "bucket",
			prefix: "",
			paths: [],
			conflictPolicy: "overwrite",
		};
		const retry = runtime.history.uploadRetryContext(report.id, request);
		for (let index = 0; index < 2_000; index += 1) {
			retry.rememberFailedItem({
				key: `token=secret-${index}`,
				path: `/fixture/${index}`,
				size: index,
			});
		}
		let count = 0;
		for await (const item of retry.failedItems()) {
			expect(item.key).toBe(`token=secret-${count++}`);
		}
		expect(count).toBe(2_000);
	});

	it("cleans archived owned partials after eviction while preserving a replacement file", async () => {
		const { root, runtime } = await harness();
		const report = runtime.createReport("download", "Downloads");
		const ownedPaths: string[] = [];
		for (let index = 0; index < 2; index += 1) {
			const path = join(root, `part-${index}`);
			const file = await open(path, "wx", 0o600);
			await file.writeFile("partial");
			const ownedPart = partialFileIdentity(path, await file.stat({ bigint: true }));
			await file.close();
			ownedPaths.push(path);
			const transfer = runtime.createTransfer(report.id, "download", connectionId, "bucket", `partial-${index}`);
			transfer.destination = join(root, `final-${index}`);
			runtime.downloadContexts.set(transfer.id, {
				destinationRoot: root,
				stripPrefix: "",
				ownedPart,
				request: {
					connectionId,
					bucket: "bucket",
					keys: [transfer.key],
					prefixes: [],
					destination: root,
					conflictPolicy: "overwrite",
				},
			});
			transfer.status = "failed";
			runtime.addReportDetail(report, {
				key: transfer.key,
				status: "failed",
				message: "Network interrupted",
			});
		}
		for (let index = 0; index < 200; index += 1) {
			const transfer = runtime.createTransfer(report.id, "download", connectionId, "bucket", String(index));
			transfer.status = "succeeded";
			runtime.addReportDetail(report, { key: transfer.key, status: "succeeded", message: "Done" });
		}
		expect(runtime.downloadContexts.size).toBe(0);
		await rename(ownedPaths[1]!, `${ownedPaths[1]!}.old`);
		await writeFile(ownedPaths[1]!, "Unrelated replacement");
		expect(await runtime.cleanupIncompletePartFiles()).toBe(1);
		await expect(readFile(ownedPaths[0]!)).rejects.toMatchObject({ code: "ENOENT" });
		expect(await readFile(ownedPaths[1]!, "utf8")).toBe("Unrelated replacement");
	});

	it("retains visible failure contexts until retry and drops successful contexts after settlement", async () => {
		const { runtime } = await harness();
		const report = runtime.createReport("upload", "Uploads");
		const transfer = runtime.createTransfer(report.id, "upload", connectionId, "bucket", "retry");
		const request: UploadRequest = {
			connectionId,
			bucket: "bucket",
			prefix: "",
			paths: [],
			conflictPolicy: "overwrite",
		};
		runtime.uploadContexts.set(transfer.id, {
			request,
			item: { key: transfer.key, path: "/fixture", size: 10 },
		});
		runtime.setAbortController(transfer.id, new AbortController());
		transfer.status = "failed";
		runtime.deleteAbortController(transfer.id);
		expect(runtime.uploadContexts.has(transfer.id)).toBe(true);
		transfer.status = "succeeded";
		runtime.setAbortController(transfer.id, new AbortController());
		runtime.emit();
		expect(runtime.uploadContexts.has(transfer.id)).toBe(true);
		runtime.deleteAbortController(transfer.id);
		expect(runtime.uploadContexts.has(transfer.id)).toBe(false);
	});

	it("retries every failed upload from disk after its transfer rows leave history", async () => {
		let failing = true;
		const uploaded: string[] = [];
		const adapter = makeAdapter({
			putObject: async ({ body, key }) => {
				for await (const _chunk of body) {
					/* consume the owned pipeline */
				}
				if (failing) throw new Error("Provider unavailable");
				uploaded.push(key);
			},
		});
		const { root, archive, historyDirectory } = await harness();
		const source = join(root, "source");
		await mkdir(source);
		await Promise.all(Array.from({ length: 400 }, (_, index) => writeFile(join(source, `key-${index}`), "content")));
		const queue = new OperationQueue(adapter, makeLogger(), undefined, archive, historyDirectory);
		const started = await queue.startUpload({
			connectionId,
			bucket: "bucket",
			prefix: "",
			paths: [source],
			conflictPolicy: "overwrite",
		});
		await waitForReport(queue, started.id);
		const report = queue.reports.find((entry) => entry.id === started.id)!;
		expect(report).toMatchObject({
			status: "failed",
			failed: 400,
			retryable: true,
			detailsArchived: true,
		});
		expect(queue.transfers).toHaveLength(200);
		failing = false;
		const replacement = await queue.retryOperation(report.id);
		await waitForCondition(() => queue.reports.find((entry) => entry.id === replacement.id)?.status === "succeeded");
		expect(new Set(uploaded).size).toBe(400);
		expect(uploaded).toHaveLength(400);
		expect(queue.reports[0]).toMatchObject({ id: replacement.id, succeeded: 400, failed: 0 });
		expect(report.retryable).toBeUndefined();
	});

	it("stops producers and keeps partial ownership when cleanup-history storage fails", async () => {
		const { root, runtime } = await harness(true);
		const report = runtime.createReport("download", "Downloads");
		const signal = runtime.operationSignal(report);
		const transfer = runtime.createTransfer(report.id, "download", connectionId, "bucket", "partial");
		const context = {
			destinationRoot: root,
			stripPrefix: "",
			ownedPart: { path: join(root, "owned.part"), dev: "1", ino: "2", birthtimeNs: "3" },
			request: {
				connectionId,
				bucket: "bucket",
				keys: ["partial"],
				prefixes: [],
				destination: root,
				conflictPolicy: "overwrite" as const,
			},
		};
		runtime.downloadContexts.set(transfer.id, context);
		transfer.status = "failed";
		for (let index = 0; index < 200; index += 1) {
			const completed = runtime.createTransfer(report.id, "upload", connectionId, "bucket", String(index));
			completed.status = "succeeded";
		}
		expect(() => runtime.emit()).not.toThrow();
		expect(signal.aborted).toBe(true);
		expect(runtime.downloadContexts.get(transfer.id)).toBe(context);
		expect(runtime.transfers).toContain(transfer);
		expect(() => runtime.createReport("upload", "New work")).toThrow("Free disk space and restart");
	});

	it("surfaces archive write failures without reporting the result as archived", async () => {
		const { archive, runtime } = await harness();
		const report = runtime.createReport("download", "Archive failure");
		vi.spyOn(archive, "append").mockImplementation(() => {
			throw new Error("Disk full");
		});
		const detail: OperationDetail = { key: "key", status: "succeeded", message: "Done" };
		expect(() => runtime.addReportDetail(report, detail)).toThrow("Disk full");
		expect(report.itemCount).toBe(0);
		expect(report.detailsArchived).toBeUndefined();
	});
});
