/* oxlint-disable vitest/require-mock-type-parameters */
import { vi } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import type { Logger } from "../logging/logger.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

export { waitForReport } from "./operationQueueTestUtils.js";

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
    deleteObjects: vi.fn(async () => undefined),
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

export function makePartialRegistry(): {
  register: (path: string) => Promise<void>;
  unregister: (path: string) => Promise<void>;
} {
  return {
    register: vi.fn(async (_path: string) => undefined),
    unregister: vi.fn(async (_path: string) => undefined),
  };
}

export async function nextTick(): Promise<void> {
  await new Promise<void>((resolve) => setImmediate(resolve));
}
