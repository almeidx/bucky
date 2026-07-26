/* oxlint-disable vitest/require-mock-type-parameters */
import { vi } from "vitest";
import type { ConnectionId, RenamePlan } from "../../shared/types.js";
import type { Logger } from "../logging/logger.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

export { waitForCondition, waitForReport } from "./operationQueueTestUtils.js";

export const connectionId = "conn" as ConnectionId;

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
    deleteObjects: vi.fn(async () => []),
    copyObject: vi.fn(async () => undefined),
    putObject: vi.fn(async () => undefined),
    putTags: vi.fn(async () => undefined),
    rewriteMetadata: vi.fn(async () => undefined),
    ...overrides,
  } as unknown as S3Adapter;
}

export function makeLogger(): Logger {
  return {
    warn: vi.fn(),
  } as unknown as Logger;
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

export function deferred(): { promise: Promise<void>; resolve(): void } {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((next) => {
    resolve = next;
  });
  return { promise, resolve };
}
