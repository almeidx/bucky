/* oxlint-disable vitest/require-mock-type-parameters */
import { Readable } from "node:stream";
import { vi } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import type { Logger } from "../logging/logger.js";
import { OperationQueue } from "./operationQueue.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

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

function hasTerminalReport(queue: OperationQueue, id: string): boolean {
  const report = queue.reports.find((item) => item.id === id);
  return Boolean(report && ["succeeded", "failed", "canceled", "skipped"].includes(report.status));
}

export async function waitForReport(
  queue: OperationQueue,
  id: string,
  timeoutMs = 5_000,
): Promise<void> {
  if (hasTerminalReport(queue, id)) {
    return;
  }
  await new Promise<void>((resolve, reject) => {
    let settled = false;
    let unsubscribe: () => void = () => undefined;
    let timeout: ReturnType<typeof setTimeout>;
    const finish = (error?: Error) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timeout);
      unsubscribe();
      if (error) {
        reject(error);
      } else {
        resolve();
      }
    };
    timeout = setTimeout(() => {
      finish(new Error("Operation report did not finish."));
    }, timeoutMs);
    unsubscribe = queue.onChange(() => {
      if (hasTerminalReport(queue, id)) {
        finish();
      }
    });
    if (hasTerminalReport(queue, id)) {
      finish();
    }
  });
}

export async function waitForCondition(fn: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (fn()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  throw new Error("Condition was not met.");
}

export function deferred(): { promise: Promise<void>; resolve(): void } {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((next) => {
    resolve = next;
  });
  return { promise, resolve };
}
