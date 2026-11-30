/* oxlint-disable vitest/require-mock-type-parameters */
import { vi } from "vitest";
import type { DownloadRequest, OperationId, TransferId, TransferItem } from "../../shared/types.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import type { DownloadPartialRegistry } from "./operationQueueDownloadPartFiles.js";
import type { DownloadTransferContext } from "./operationQueueHistory.js";
import { OperationQueueRuntime } from "./operationQueueRuntime.js";
import { connectionId, makeLogger } from "./operationQueueTestUtils.js";

export function makeContext(
	destinationRoot: string,
	overrides: Partial<DownloadRequest> = {},
): DownloadTransferContext {
	return {
		request: {
			connectionId,
			bucket: "bucket",
			keys: ["file.txt"],
			prefixes: [],
			destination: destinationRoot,
			destinationKind: "directory",
			conflictPolicy: "overwrite",
			...overrides,
		},
		destinationRoot,
		stripPrefix: "",
	};
}

export function makeTransfer(key: string): TransferItem {
	return {
		id: "transfer_download" as TransferId,
		operationId: "op_download" as OperationId,
		kind: "download",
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
export function makeRuntime(input: {
	send: (command: unknown, options?: unknown) => Promise<unknown>;
	partialRegistry?: DownloadPartialRegistry;
}): OperationQueueRuntime {
	const client = { send: input.send } as Awaited<ReturnType<S3Adapter["bundle"]>>["client"];
	const runtime = new OperationQueueRuntime({
		adapter: {
			bundle: vi.fn(async () => ({ client }) as Awaited<ReturnType<S3Adapter["bundle"]>>),
		} as unknown as S3Adapter,
		logger: makeLogger(),
		partialRegistry: input.partialRegistry ?? makePartialRegistry(),
	});
	vi.spyOn(runtime, "setAbortController");
	vi.spyOn(runtime, "deleteAbortController");
	return runtime;
}

export function makePartialRegistry(): DownloadPartialRegistry {
	return {
		register: vi.fn(async () => undefined),
		unregister: vi.fn(async () => undefined),
	};
}
