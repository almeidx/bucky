import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Readable } from "node:stream";
import { vi } from "vitest";
import { isTerminalOperationStatus } from "../../shared/guards.js";
import type { ConnectionId, OperationId, TransferId, TransferItem } from "../../shared/types.js";
import type { Logger } from "../logging/logger.js";
import { OperationReportArchive } from "../reports/operationReportArchive.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import { OperationQueue } from "./operationQueue.js";
import type { DownloadPartialRegistry } from "./operationQueueDownloadPartFiles.js";
import { type OperationQueueOptions, OperationQueueRuntime } from "./operationQueueRuntime.js";

const DEFAULT_WAIT_TIMEOUT_MS = 5000;

interface WaitOptions {
	timeoutMs?: number;
	label?: string;
}

function hasTerminalReport(queue: OperationQueue, id: string): boolean {
	const report = queue.reports.find((item) => item.id === id);
	return report !== undefined && isTerminalOperationStatus(report.status);
}

export async function waitForReport(queue: OperationQueue, id: string, options: WaitOptions = {}): Promise<void> {
	const timeoutMs = options.timeoutMs ?? DEFAULT_WAIT_TIMEOUT_MS;
	if (hasTerminalReport(queue, id)) {
		return;
	}
	await new Promise<void>((resolve, reject) => {
		let unsubscribe: () => void = () => undefined;
		const timer = setTimeout(() => {
			unsubscribe();
			const status = queue.reports.find((item) => item.id === id)?.status ?? "no report";
			const label = options.label ? ` (${options.label})` : "";
			reject(new Error(`waitForReport${label} timed out after ${timeoutMs}ms for "${id}"; last status: ${status}`));
		}, timeoutMs);
		const finishWhenTerminal = (): void => {
			if (!hasTerminalReport(queue, id)) {
				return;
			}
			clearTimeout(timer);
			unsubscribe();
			resolve();
		};
		unsubscribe = queue.onChange(finishWhenTerminal);
		finishWhenTerminal();
	});
}

export async function waitForCondition(fn: () => boolean, options: WaitOptions = {}): Promise<void> {
	const timeoutMs = options.timeoutMs ?? DEFAULT_WAIT_TIMEOUT_MS;
	const deadline = Date.now() + timeoutMs;
	while (!fn()) {
		if (Date.now() > deadline) {
			const label = options.label ? ` (${options.label})` : "";
			throw new Error(`waitForCondition${label} timed out after ${timeoutMs}ms`);
		}
		await new Promise<void>((resolve) => setImmediate(resolve));
	}
}

export const connectionId = "conn" as ConnectionId;

export async function drainReadable(readable: Readable): Promise<void> {
	for await (const _chunk of readable);
}

/* oxlint-disable vitest/require-mock-type-parameters */
export function makeAdapter(overrides: Partial<S3Adapter> = {}): S3Adapter {
	return {
		listObjectsRecursive: vi.fn(async function* () {}),
		headObject: vi.fn(async () => {
			throw {
				name: "NoSuchKey",
				message: "missing",
				$metadata: { httpStatusCode: 404 },
			};
		}),
		deleteObjects: vi.fn(async (_connectionId, _bucket, keys: string[]) =>
			keys.map((key) => ({ key, status: "succeeded", message: "Delete request completed." })),
		),
		copyObject: vi.fn(async () => ({})),
		putObject: vi.fn(async () => undefined),
		putTags: vi.fn(async () => undefined),
		rewriteMetadata: vi.fn(async () => undefined),
		...overrides,
	} as unknown as S3Adapter;
}
/* oxlint-enable vitest/require-mock-type-parameters */

export function makeLogger(): Logger {
	return {
		warn: vi.fn<Logger["warn"]>(),
	} as unknown as Logger;
}

export function makePartialRegistry(): DownloadPartialRegistry {
	return {
		register: vi.fn<DownloadPartialRegistry["register"]>(async () => undefined),
		unregister: vi.fn<DownloadPartialRegistry["unregister"]>(async () => undefined),
	};
}

/** Every collaborator a queue needs; its report archive and retry history go under a directory of their own. */
export function makeQueueOptions(
	adapter: S3Adapter = makeAdapter(),
	overrides: Partial<Omit<OperationQueueOptions, "adapter">> = {},
): OperationQueueOptions {
	const root = join(tmpdir(), `bucky-queue-test-${randomUUID()}`);
	return {
		adapter,
		logger: makeLogger(),
		partialRegistry: makePartialRegistry(),
		reportArchive: new OperationReportArchive(join(root, "reports")),
		historyDirectory: join(root, "history"),
		...overrides,
	};
}

export function makeQueue(
	adapter?: S3Adapter,
	overrides?: Partial<Omit<OperationQueueOptions, "adapter">>,
): OperationQueue {
	return new OperationQueue(makeQueueOptions(adapter, overrides));
}

/** A real runtime whose transfer-controller registration can be observed. */
export function makeObservedRuntime(
	adapter?: S3Adapter,
	overrides?: Partial<Omit<OperationQueueOptions, "adapter">>,
): OperationQueueRuntime {
	const runtime = new OperationQueueRuntime(makeQueueOptions(adapter, overrides));
	vi.spyOn(runtime, "setAbortController");
	vi.spyOn(runtime, "deleteAbortController");
	return runtime;
}

export function makeTransfer(
	kind: "download" | "upload",
	key: string,
	overrides: Partial<TransferItem> = {},
): TransferItem {
	return {
		id: `transfer_${kind}` as TransferId,
		operationId: `op_${kind}` as OperationId,
		kind,
		status: "queued",
		connectionId,
		bucket: "bucket",
		key,
		bytesDone: 0,
		attempts: 0,
		message: "Queued.",
		...overrides,
	};
}
