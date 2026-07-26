/* oxlint-disable vitest/require-mock-type-parameters */
import { Readable } from "node:stream";
import { vi } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import type { Logger } from "../logging/logger.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

export { waitForCondition, waitForReport } from "./operationQueueTestUtils.js";

export const connectionId = "conn" as ConnectionId;

export function failingReadable(): Readable {
  let step = 0;
  const stream = new Readable({
    read() {
      if (step === 0) {
        step = 1;
        this.push(Buffer.from("hel"));
        return;
      }
      if (step === 1) {
        step = 2;
        this.destroy(new Error("network drop"));
      }
    },
  });
  return stream;
}

export function hangingReadable(): Readable {
  let emitted = false;
  return new Readable({
    read() {
      if (emitted) {
        return;
      }
      emitted = true;
      this.push(Buffer.from("hel"));
    },
  });
}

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

export function deferred(): { promise: Promise<void>; resolve(): void } {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((next) => {
    resolve = next;
  });
  return { promise, resolve };
}
