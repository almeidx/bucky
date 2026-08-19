/* oxlint-disable vitest/require-mock-type-parameters */
import { Readable } from "node:stream";
import { vi } from "vitest";
import type { S3Adapter } from "../s3/s3Adapter.js";

export {
  connectionId,
  deferred,
  makeLogger,
  waitForCondition,
  waitForReport,
} from "./operationQueueTestUtils.js";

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

export function makePartialRegistry(): {
  register: (path: string) => Promise<void>;
  unregister: (path: string) => Promise<void>;
} {
  return {
    register: vi.fn(async (_path: string) => undefined),
    unregister: vi.fn(async (_path: string) => undefined),
  };
}
