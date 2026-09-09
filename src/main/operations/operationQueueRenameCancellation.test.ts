/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import type { OperationReport } from "../../shared/types.js";
import type { Logger } from "../logging/logger.js";
import { OperationQueue } from "./operationQueue.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import {
  connectionId,
  copiedSourceIdentity,
  makeAdapter,
  makeLogger,
  waitForCondition,
  waitForReport,
} from "./operationQueueRenameTestHarness.js";

const singleItem = {
  sourceKey: "old/a.txt",
  destinationKey: "new/a.txt",
  deleteOriginalAfterCopy: true,
};

async function startRename(
  queue: OperationQueue,
  overrides: Record<string, unknown> = {},
): Promise<OperationReport> {
  return await queue.startRename(connectionId, {
    sourceBucket: "source",
    destinationBucket: "dest",
    remoteConflictPolicy: "overwrite",
    items: [singleItem],
    requiresMultipartCopy: false,
    warning: "copy then delete",
    ...overrides,
  });
}

function cancelOnRunning(queue: OperationQueue, isReady: (succeeded: number) => boolean): void {
  let canceled = false;
  queue.onChange(() => {
    const report = queue.reports.find((item) => item.kind === "rename");
    if (!canceled && report?.status === "running" && isReady(report.succeeded)) {
      canceled = true;
      queue.cancelOperation(report.id);
    }
  });
}

describe("operationQueue rename cancellation", () => {
  it("cancels rename while waiting for a destination conflict check", async () => {
    const destinationCheckGate = Promise.withResolvers<void>();
    let headSignal: AbortSignal | undefined;
    const adapter = makeAdapter({
      headObject: vi.fn(async (_connectionId, _bucket, _key, _includeTags, options) => {
        headSignal = options?.abortSignal;
        await destinationCheckGate.promise;
        if (headSignal?.aborted) {
          throw new DOMException("The operation was aborted.", "AbortError");
        }
        return {
          bucket: "dest",
          key: "new/a.txt",
          escapedKey: "new/a.txt",
          s3Uri: "s3://dest/new/a.txt",
          metadata: {},
        };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    const report = await startRename(queue);

    await waitForCondition(() => Boolean(headSignal));
    queue.cancelOperation(report.id);
    expect(headSignal?.aborted).toBe(true);
    destinationCheckGate.resolve();
    await waitForReport(queue, report.id);

    expect(adapter.copyObject).not.toHaveBeenCalled();
    expect(adapter.deleteCopiedSource).not.toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "canceled",
        canceled: 1,
      }),
    );
    expect(queue.reports[0]?.details[0]).toEqual(
      expect.objectContaining({
        key: "old/a.txt",
        targetKey: "new/a.txt",
        status: "canceled",
        message: "Canceled before destination conflict check finished.",
      }),
    );
  });

  it("cancels rename after destination check before copy starts", async () => {
    const destinationCheckGate = Promise.withResolvers<void>();
    let headSignal: AbortSignal | undefined;
    const adapter = makeAdapter({
      headObject: vi.fn(async (_connectionId, _bucket, _key, _includeTags, options) => {
        headSignal = options?.abortSignal;
        await destinationCheckGate.promise;
        throw {
          name: "NoSuchKey",
          message: "missing",
          $metadata: { httpStatusCode: 404 },
        };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    const report = await startRename(queue);

    await waitForCondition(() => Boolean(headSignal));
    queue.cancelOperation(report.id);
    expect(headSignal?.aborted).toBe(true);
    destinationCheckGate.resolve();
    await waitForReport(queue, report.id);

    expect(adapter.headObject).toHaveBeenCalledWith(
      connectionId,
      "dest",
      "new/a.txt",
      false,
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(adapter.copyObject).not.toHaveBeenCalled();
    expect(adapter.deleteCopiedSource).not.toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "canceled",
        succeeded: 0,
        failed: 0,
        canceled: 0,
      }),
    );
    expect(queue.reports[0]?.details).toEqual([]);
  });

  it.each([
    {
      name: "cancels rename when provider copy observes abort before finishing",
      abortInCopy: true,
      message: "Cancel requested before move finished; original was left untouched.",
    },
    {
      name: "does not delete the original when rename is canceled after copy finishes",
      abortInCopy: false,
      message: "Cancel requested after destination copy; original was left untouched.",
    },
  ])("$name", async ({ abortInCopy, message }) => {
    const copyGate = Promise.withResolvers<void>();
    let copySignal: AbortSignal | undefined;
    const adapter = makeAdapter({
      copyObject: vi.fn(async (input: { abortSignal?: AbortSignal }) => {
        copySignal = input.abortSignal;
        await copyGate.promise;
        if (abortInCopy && copySignal?.aborted) {
          throw new DOMException("The operation was aborted.", "AbortError");
        }
        return { sourceIdentity: copiedSourceIdentity };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    const report = await startRename(queue);

    await waitForCondition(() => Boolean(copySignal));
    queue.cancelOperation(report.id);
    expect(copySignal?.aborted).toBe(true);
    copyGate.resolve();
    await waitForReport(queue, report.id);

    expect(adapter.deleteCopiedSource).not.toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "canceled",
        canceled: 1,
        failed: 0,
      }),
    );
    expect(queue.reports[0]?.details[0]).toEqual(
      expect.objectContaining({
        key: "old/a.txt",
        targetKey: "new/a.txt",
        status: "canceled",
        message,
      }),
    );
  });

  it("cancels rename from running notification before destination checks", async () => {
    const adapter = makeAdapter({
      headObject: vi.fn(async () => {
        throw new Error("Destination check should not start after cancellation.");
      }),
      copyObject: vi.fn(async () => {
        throw new Error("Copy should not start after cancellation.");
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    cancelOnRunning(queue, () => true);

    const report = await startRename(queue);
    await waitForReport(queue, report.id);

    expect(adapter.headObject).not.toHaveBeenCalled();
    expect(adapter.copyObject).not.toHaveBeenCalled();
    expect(adapter.deleteCopiedSource).not.toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "canceled",
        succeeded: 0,
        failed: 0,
        canceled: 0,
      }),
    );
    expect(queue.reports[0]?.details).toEqual([]);
  });

  it("stops recursive prefix rename enumeration after cancellation", async () => {
    const continueListing = Promise.withResolvers<void>();
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(async function* () {
        yield { key: "old/a.txt", size: 100 };
        await continueListing.promise;
        yield { key: "old/b.txt", size: 200 };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    const report = await startRename(queue, {
      items: [],
      prefixItems: [{ sourcePrefix: "old/", destinationPrefix: "new/" }],
    });

    await waitForCondition(() => vi.mocked(adapter.deleteCopiedSource).mock.calls.length === 1);
    queue.cancelOperation(report.id);
    continueListing.resolve();
    await waitForReport(queue, report.id);

    expect(adapter.copyObject).toHaveBeenCalledTimes(1);
    expect(adapter.copyObject).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceKey: "old/a.txt",
        destinationKey: "new/a.txt",
        size: 100,
      }),
    );
    expect(adapter.deleteCopiedSource).toHaveBeenCalledTimes(1);
    expect(adapter.deleteCopiedSource).toHaveBeenCalledWith(
      connectionId,
      "source",
      "old/a.txt",
      copiedSourceIdentity,
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "canceled",
        succeeded: 1,
      }),
    );
    expect(queue.reports[0]?.details).toEqual([
      expect.objectContaining({
        key: "old/a.txt",
        targetKey: "new/a.txt",
        status: "succeeded",
      }),
    ]);
  });

  it("stops recursive prefix rename before listing the next prefix after cancellation", async () => {
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(async function* (_connectionId, _bucket, prefix) {
        if (prefix === "old/") {
          yield { key: "old/a.txt", size: 100 };
          return;
        }
        throw new Error("Second prefix should not be listed after cancellation.");
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    cancelOnRunning(queue, (succeeded) => succeeded === 1);

    const report = await startRename(queue, {
      items: [],
      prefixItems: [
        { sourcePrefix: "old/", destinationPrefix: "new/" },
        { sourcePrefix: "later/", destinationPrefix: "later-new/" },
      ],
    });
    await waitForReport(queue, report.id);

    expect(adapter.listObjectsRecursive).toHaveBeenCalledTimes(1);
    expect(adapter.listObjectsRecursive).toHaveBeenCalledWith(
      connectionId,
      "source",
      "old/",
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(adapter.copyObject).toHaveBeenCalledTimes(1);
    expect(adapter.deleteCopiedSource).toHaveBeenCalledTimes(1);
    expect(queue.reports.find((item) => item.id === report.id)).toEqual(
      expect.objectContaining({
        status: "canceled",
        succeeded: 1,
        failed: 0,
      }),
    );
  });

  it("reports recursive rename listing abort errors as canceled after operation cancellation", async () => {
    const continueListing = Promise.withResolvers<void>();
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
              throw new Error("provider observed rename abort");
            },
          }) as AsyncIterableIterator<{ key: string; size?: number }>,
      ) as unknown as S3Adapter["listObjectsRecursive"],
    });
    const queue = new OperationQueue(adapter, { warn } as unknown as Logger);
    const report = await startRename(queue, {
      items: [],
      prefixItems: [{ sourcePrefix: "old/", destinationPrefix: "new/" }],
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
        summary: "rename canceled: 0 succeeded, 0 failed, 0 canceled, 0 skipped.",
      }),
    );
    expect(adapter.copyObject).not.toHaveBeenCalled();
    expect(adapter.deleteCopiedSource).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });
});
