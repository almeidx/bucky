/* oxlint-disable vitest/require-mock-type-parameters */
import { vi } from "vitest";
import type { RenamePlan } from "../../shared/types.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import { makeAdapter } from "./operationQueueTestUtils.js";

export const copiedSourceIdentity = {
	etag: '"source-etag"',
	versionId: "source-version",
	size: 5,
};

/** The shared adapter fixture with a copy that reports its source revision, as a move requires. */
export function makeRenameAdapter(overrides: Partial<S3Adapter> = {}): S3Adapter {
	return makeAdapter({
		deleteCopiedSource: vi.fn<S3Adapter["deleteCopiedSource"]>(async (_connectionId, _bucket, key) => ({
			key,
			status: "succeeded",
			message: "Deleted current version.",
		})),
		copyObject: vi.fn(async () => ({ sourceIdentity: copiedSourceIdentity })),
		...overrides,
	});
}

export function minimalRenamePlan(): RenamePlan {
	return {
		operation: "move",
		sourceBucket: "source",
		destinationBucket: "dest",
		remoteConflictPolicy: "overwrite",
		items: [
			{
				sourceKey: "old/a.txt",
				destinationKey: "new/a.txt",
				size: 5,
				deleteOriginalAfterCopy: true,
			},
		],
		prefixItems: [{ sourcePrefix: "old/", destinationPrefix: "new/" }],
		requiresMultipartCopy: false,
		warning: "copy then delete",
	};
}
