/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import type { Logger } from "../logging/logger.js";
import { OperationQueue } from "./operationQueue.js";
import {
  connectionId,
  makeAdapter,
  makeLogger,
  waitForReport,
} from "./operationQueueRenameTestHarness.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

describe("operationQueue recursive rename failure operation", () => {
  it("fails recursive rename reports when prefix listing fails without cancellation", async () => {
    const warn = vi.fn(async () => undefined);
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(
        () =>
          ({
            [Symbol.asyncIterator]() {
              return this;
            },
            async next() {
              throw new Error("listing failed");
            },
          }) as AsyncIterableIterator<{ key: string; size?: number }>,
      ) as unknown as S3Adapter["listObjectsRecursive"],
    });
    const queue = new OperationQueue(adapter, { warn } as unknown as Logger);

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [],
      prefixItems: [{ sourcePrefix: "old/", destinationPrefix: "new/" }],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });
    await waitForReport(queue, report.id);

    expect(adapter.copyObject).not.toHaveBeenCalled();
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports.find((item) => item.id === report.id)).toEqual(
      expect.objectContaining({
        status: "failed",
        failed: 1,
        summary: "listing failed",
      }),
    );
    expect(warn).toHaveBeenCalledWith(
      "Operation failed: rename",
      expect.objectContaining({ message: "listing failed" }),
    );
  });

  it("does not delete recursive prefix originals whose copy failed", async () => {
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(async function* () {
        yield { key: "old/a.txt", size: 100 };
        yield { key: "old/b.txt", size: 200 };
      }),
      copyObject: vi.fn(async (input: { sourceKey: string }) => {
        if (input.sourceKey === "old/a.txt") {
          throw {
            name: "AccessDenied",
            message: "Access denied",
            $metadata: { httpStatusCode: 403 },
          };
        }
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "cancel",
      items: [],
      prefixItems: [{ sourcePrefix: "old/", destinationPrefix: "new/" }],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });
    await waitForReport(queue, report.id);

    expect(adapter.deleteObjects).toHaveBeenCalledTimes(1);
    expect(adapter.deleteObjects).toHaveBeenCalledWith(
      connectionId,
      "source",
      ["old/b.txt"],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "failed",
        succeeded: 1,
        failed: 1,
      }),
    );
    expect(queue.reports[0]?.details).toEqual([
      expect.objectContaining({
        key: "old/a.txt",
        targetKey: "new/a.txt",
        status: "failed",
        error: expect.objectContaining({ category: "access-denied" }),
      }),
      expect.objectContaining({
        key: "old/b.txt",
        targetKey: "new/b.txt",
        status: "succeeded",
      }),
    ]);
  });
});
