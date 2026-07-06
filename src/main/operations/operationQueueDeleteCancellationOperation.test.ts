/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import type { Logger } from "../logging/logger.js";
import { OperationQueue } from "./operationQueue.js";
import {
  connectionId,
  deferred,
  makeAdapter,
  makeLogger,
  waitForCondition,
  waitForReport,
} from "./operationQueueDeleteTestHarness.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

describe("operationQueue delete cancellation operation", () => {
  it("does not flush discovered recursive delete keys after cancellation", async () => {
    const firstKeyProcessed = deferred();
    const continueListing = deferred();
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(async function* () {
        yield { key: "prefix/a.txt" };
        firstKeyProcessed.resolve();
        await continueListing.promise;
        yield { key: "prefix/b.txt" };
      }),
      deleteObjects: vi.fn(async () => {
        throw new Error("delete should not start after cancellation");
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startDelete({
      connectionId,
      bucket: "bucket",
      keys: [],
      prefixes: ["prefix/"],
    });

    await firstKeyProcessed.promise;
    queue.cancelOperation(report.id);
    continueListing.resolve();
    await waitForReport(queue, report.id);

    expect(adapter.listObjectsRecursive).toHaveBeenCalledWith(
      connectionId,
      "bucket",
      "prefix/",
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "canceled",
        details: [],
      }),
    );
  });

  it("stops recursive delete before listing the next prefix after cancellation", async () => {
    let queue: OperationQueue;
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(async function* (_connectionId, _bucket, prefix) {
        if (prefix === "second/") {
          throw new Error("second prefix should not be listed after cancellation");
        }
        yield { key: "first/a.txt" };
        const report = queue.reports.find((item) => item.kind === "delete");
        queue.cancelOperation(report!.id);
      }),
      deleteObjects: vi.fn(async () => {
        throw new Error("delete should not start after cancellation");
      }),
    });
    queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startDelete({
      connectionId,
      bucket: "bucket",
      keys: [],
      prefixes: ["first/", "second/"],
    });
    await waitForReport(queue, report.id);

    expect(adapter.listObjectsRecursive).toHaveBeenCalledTimes(1);
    expect(adapter.listObjectsRecursive).toHaveBeenCalledWith(
      connectionId,
      "bucket",
      "first/",
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "canceled",
        succeeded: 0,
        failed: 0,
        details: [],
      }),
    );
  });

  it("reports recursive delete listing abort errors as canceled after operation cancellation", async () => {
    const continueListing = deferred();
    const warn = vi.fn(async () => undefined);
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(
        () =>
          ({
            [Symbol.asyncIterator]() {
              return this;
            },
            async next() {
              await continueListing.promise;
              throw new Error("provider observed delete abort");
            },
          }) as AsyncIterableIterator<{ key: string }>,
      ) as unknown as S3Adapter["listObjectsRecursive"],
      deleteObjects: vi.fn(async () => {
        throw new Error("delete should not start after listing abort");
      }),
    });
    const queue = new OperationQueue(adapter, { warn } as unknown as Logger);

    const report = await queue.startDelete({
      connectionId,
      bucket: "bucket",
      keys: [],
      prefixes: ["prefix/"],
    });

    await waitForCondition(() => queue.reports[0]?.status === "running");
    queue.cancelOperation(report.id);
    continueListing.resolve();
    await waitForReport(queue, report.id);

    expect(queue.reports.find((item) => item.id === report.id)).toEqual(
      expect.objectContaining({
        status: "canceled",
        failed: 0,
        canceled: 0,
        details: [],
        summary: "delete canceled: 0 succeeded, 0 failed, 0 canceled, 0 skipped.",
      }),
    );
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });
});
