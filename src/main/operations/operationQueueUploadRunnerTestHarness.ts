/* oxlint-disable vitest/require-mock-type-parameters */
import { vi } from "vitest";
import type { S3Adapter } from "../s3/s3Adapter.js";
import type { OperationQueueRuntime } from "./operationQueueRuntime.js";
import { connectionId, drainReadable, makeObservedRuntime } from "./operationQueueTestUtils.js";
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

export function makeUploadRuntime(adapter: UploadAdapter = makeAdapter()): OperationQueueRuntime {
	return makeObservedRuntime(adapter as S3Adapter);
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
