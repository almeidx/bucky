/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import type { Logger } from "../logging/logger.js";
import { OperationQueue } from "./operationQueue.js";
import { waitForReport } from "./operationQueueTestUtils.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

const connectionId = "conn" as ConnectionId;

describe("OperationQueue", () => {
  it("unsubscribes change listeners from later queue updates", async () => {
    const adapter = makeAdapter();
    const queue = new OperationQueue(adapter, makeLogger());
    let calls = 0;
    const unsubscribe = queue.onChange(() => {
      calls += 1;
    });

    const first = await queue.startDelete({
      connectionId,
      bucket: "bucket",
      keys: ["one.txt"],
      prefixes: [],
    });
    await waitForReport(queue, first.id, {
      label: "first delete reaches terminal state before unsubscribe",
    });

    expect(calls).toBeGreaterThan(0);
    unsubscribe();
    const callsAfterUnsubscribe = calls;

    const second = await queue.startDelete({
      connectionId,
      bucket: "bucket",
      keys: ["two.txt"],
      prefixes: [],
    });
    await waitForReport(queue, second.id, {
      label: "second delete reaches terminal state after unsubscribe",
    });

    expect(calls).toBe(callsAfterUnsubscribe);
  });

  it("isolates failing change listeners from later listeners and queue completion", async () => {
    const adapter = makeAdapter();
    const logger = makeLogger();
    const queue = new OperationQueue(adapter, logger);
    const listenerError = new Error("listener failed");
    const laterListener = vi.fn();

    queue.onChange(() => {
      throw listenerError;
    });
    queue.onChange(laterListener);

    const report = await queue.startDelete({
      connectionId,
      bucket: "bucket",
      keys: ["one.txt"],
      prefixes: [],
    });
    await waitForReport(queue, report.id, {
      label: "delete reaches terminal state despite throwing listener",
    });

    expect(laterListener).toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "succeeded",
        succeeded: 1,
      }),
    );
    expect(logger.warn).toHaveBeenCalledWith("Operation queue listener failed", listenerError);
  });
});

function makeAdapter(overrides: Partial<S3Adapter> = {}): S3Adapter {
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

function makeLogger(): Logger {
  return {
    warn: vi.fn(),
  } as unknown as Logger;
}
