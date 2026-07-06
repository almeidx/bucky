import type { Readable } from "node:stream";
import { vi } from "vitest";
import type { Logger } from "../logging/logger.js";
import { OperationQueue } from "./operationQueue.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

export function makeAdapter(overrides: Partial<S3Adapter> = {}): S3Adapter {
  return {
    listObjectsRecursive: vi.fn<S3Adapter["listObjectsRecursive"]>(
      async function* () {},
    ) as S3Adapter["listObjectsRecursive"],
    headObject: vi.fn<S3Adapter["headObject"]>(async () => {
      throw {
        name: "NoSuchKey",
        message: "missing",
        $metadata: { httpStatusCode: 404 },
      };
    }) as S3Adapter["headObject"],
    deleteObjects: vi.fn<S3Adapter["deleteObjects"]>(async () => []) as S3Adapter["deleteObjects"],
    copyObject: vi.fn<S3Adapter["copyObject"]>(async () => undefined) as S3Adapter["copyObject"],
    putObject: vi.fn<S3Adapter["putObject"]>(async () => undefined) as S3Adapter["putObject"],
    putTags: vi.fn<S3Adapter["putTags"]>(async () => undefined) as S3Adapter["putTags"],
    rewriteMetadata: vi.fn<S3Adapter["rewriteMetadata"]>(
      async () => undefined,
    ) as S3Adapter["rewriteMetadata"],
    ...overrides,
  } as unknown as S3Adapter;
}

export function makeLogger(): Logger {
  return {
    warn: vi.fn<Logger["warn"]>(),
  } as unknown as Logger;
}

function hasTerminalReport(queue: OperationQueue, id: string): boolean {
  const report = queue.reports.find((item) => item.id === id);
  return Boolean(report && ["succeeded", "failed", "canceled", "skipped"].includes(report.status));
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

export async function drainReadable(readable: Readable): Promise<void> {
  for await (const _chunk of readable) {
    // drain stream
  }
}

export function deferred(): { promise: Promise<void>; resolve(): void } {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((next) => {
    resolve = next;
  });
  return { promise, resolve };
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
