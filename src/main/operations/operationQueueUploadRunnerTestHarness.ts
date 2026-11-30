/* oxlint-disable vitest/require-mock-type-parameters */
import { vi } from "vitest";
import type { OperationId, TransferId, TransferItem } from "../../shared/types.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import { OperationQueueRuntime } from "./operationQueueRuntime.js";
import { connectionId, drainReadable, makeLogger } from "./operationQueueTestUtils.js";
import type { UploadPlanItem } from "./operationQueueUploadDiscovery.js";

type UploadAdapter = Pick<S3Adapter, "headObject" | "putObject">;

export function makeRequest(conflictPolicy: "overwrite" | "skip" | "cancel") {
	return {
		connectionId,
		bucket: "bucket",
		prefix: "uploads/",
		paths: [],
		conflictPolicy,
	};
}

export function makeItem(path: string, key: string, size: number): UploadPlanItem {
	return { path, key, size };
}

export function makeTransfer(key: string): TransferItem {
	return {
		id: "transfer_upload" as TransferId,
		operationId: "op_upload" as OperationId,
		kind: "upload",
		status: "queued",
		connectionId,
		bucket: "bucket",
		key,
		bytesDone: 0,
		attempts: 0,
		message: "Queued.",
	};
}

/** A real runtime whose transfer-controller registration can be observed. */
export function makeRuntime(adapter: UploadAdapter = makeAdapter()): OperationQueueRuntime {
	const runtime = new OperationQueueRuntime({ adapter: adapter as S3Adapter, logger: makeLogger() });
	vi.spyOn(runtime, "setAbortController");
	vi.spyOn(runtime, "deleteAbortController");
	return runtime;
}

export function makeAdapter(overrides: Partial<UploadAdapter> = {}): UploadAdapter {
	return {
		headObject: vi.fn<S3Adapter["headObject"]>(async () => {
			throw Object.assign(new Error("not found"), { $metadata: { httpStatusCode: 404 } });
		}) as S3Adapter["headObject"],
		putObject: vi.fn<S3Adapter["putObject"]>(async (input) => {
			await drainReadable(input.body);
		}) as S3Adapter["putObject"],
		...overrides,
	};
}
