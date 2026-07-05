/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it } from "vitest";
import { OperationQueue } from "./operationQueue.js";
import {
  connectionId,
  makeAdapter,
  makeLogger,
  waitForReport,
} from "./operationQueueRenameTestHarness.js";

describe("operationQueue single-object rename operation", () => {
  it("moves a single object to an exact same-prefix destination key", async () => {
    const adapter = makeAdapter();
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      operation: "move",
      sourceBucket: "source",
      destinationBucket: "source",
      destinationPrefix: "api/",
      remoteConflictPolicy: "cancel",
      items: [
        {
          sourceKey: "api/meta.json",
          destinationKey: "api/schema.json",
          size: 42,
          deleteOriginalAfterCopy: true,
        },
      ],
      prefixItems: [],
      requiresMultipartCopy: false,
      warning:
        "S3 rename is copy followed by delete. The original is deleted only after its copy succeeds; partial failure may leave data in both places.",
    });
    await waitForReport(queue, report.id);

    expect(adapter.headObject).toHaveBeenCalledWith(
      connectionId,
      "source",
      "api/schema.json",
      false,
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(adapter.copyObject).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionId,
        sourceBucket: "source",
        sourceKey: "api/meta.json",
        destinationBucket: "source",
        destinationKey: "api/schema.json",
        size: 42,
        abortSignal: expect.any(AbortSignal),
      }),
    );
    expect(adapter.deleteObjects).toHaveBeenCalledWith(
      connectionId,
      "source",
      ["api/meta.json"],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        kind: "rename",
        status: "succeeded",
        succeeded: 1,
        failed: 0,
      }),
    );
  });

  it("copies objects without deleting originals", async () => {
    const adapter = makeAdapter();
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      operation: "copy",
      sourceBucket: "source",
      destinationBucket: "dest",
      items: [
        {
          sourceKey: "old/a.txt",
          destinationKey: "new/a.txt",
          size: 6 * 1024 * 1024 * 1024,
          deleteOriginalAfterCopy: false,
        },
      ],
      remoteConflictPolicy: "cancel",
      requiresMultipartCopy: true,
      warning: "copy without delete",
    });
    await waitForReport(queue, report.id);

    expect(adapter.copyObject).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionId,
        sourceBucket: "source",
        sourceKey: "old/a.txt",
        destinationBucket: "dest",
        destinationKey: "new/a.txt",
        size: 6 * 1024 * 1024 * 1024,
        abortSignal: expect.any(AbortSignal),
      }),
    );
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        kind: "copy",
        status: "succeeded",
        succeeded: 1,
      }),
    );
    expect(queue.reports[0]?.details[0]).toEqual(
      expect.objectContaining({
        message: "Copied destination; original left untouched.",
        status: "succeeded",
      }),
    );
  });
});
