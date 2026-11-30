/* oxlint-disable vitest/require-mock-type-parameters */
import { vi } from "vitest";
import type { DownloadRequest } from "../../shared/types.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import { DownloadDirectory } from "./operationQueueDownloadDirectory.js";
import type { DownloadPartialRegistry } from "./operationQueueDownloadPartFiles.js";
import type { DownloadTransferContext } from "./operationQueueHistory.js";
import type { OperationQueueRuntime } from "./operationQueueRuntime.js";
import { connectionId, makeObservedRuntime } from "./operationQueueTestUtils.js";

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
		directory: overrides.destinationKind === "file" ? undefined : new DownloadDirectory(destinationRoot),
	};
}

export function makeDownloadRuntime(input: {
	send: (command: unknown, options?: unknown) => Promise<unknown>;
	partialRegistry?: DownloadPartialRegistry;
}): OperationQueueRuntime {
	const client = { send: input.send } as Awaited<ReturnType<S3Adapter["bundle"]>>["client"];
	return makeObservedRuntime(
		{ bundle: vi.fn(async () => ({ client }) as Awaited<ReturnType<S3Adapter["bundle"]>>) } as unknown as S3Adapter,
		{ ...(input.partialRegistry && { partialRegistry: input.partialRegistry }) },
	);
}
