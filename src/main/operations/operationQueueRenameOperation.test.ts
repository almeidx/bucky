/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import type { RenamePlan } from "../../shared/types.js";
import { OperationQueue } from "./operationQueue.js";
import {
  connectionId,
  makeAdapter,
  makeLogger,
  minimalRenamePlan,
  waitForReport,
} from "./operationQueueRenameTestHarness.js";

describe("operationQueue rename operation", () => {
  it("normalizes rename plans before conflict checks or copy calls", async () => {
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(async function* () {
        yield { key: " old-prefix/b.txt", size: 7 };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(" conn ", {
      sourceBucket: " source ",
      destinationBucket: " dest ",
      sourcePrefix: " old/",
      destinationPrefix: " new/",
      remoteConflictPolicy: "overwrite",
      items: [
        {
          sourceKey: " old/a.txt ",
          destinationKey: " new/a.txt ",
          size: 5,
          deleteOriginalAfterCopy: true,
        },
      ],
      prefixItems: [{ sourcePrefix: " old-prefix/", destinationPrefix: " new-prefix/" }],
      requiresMultipartCopy: true,
      warning: " copy then delete ",
    });

    await waitForReport(queue, report.id);

    expect(adapter.copyObject).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        connectionId: "conn",
        sourceBucket: "source",
        sourceKey: " old/a.txt ",
        destinationBucket: "dest",
        destinationKey: " new/a.txt ",
        size: 5,
      }),
    );
    expect(adapter.listObjectsRecursive).toHaveBeenCalledWith(
      "conn",
      "source",
      " old-prefix/",
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(adapter.copyObject).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        connectionId: "conn",
        sourceBucket: "source",
        sourceKey: " old-prefix/b.txt",
        destinationBucket: "dest",
        destinationKey: " new-prefix/b.txt",
        size: 7,
      }),
    );
    expect(adapter.deleteObjects).toHaveBeenNthCalledWith(
      1,
      "conn",
      "source",
      [" old/a.txt "],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
  });

  it("rejects malformed rename plans before reports or provider calls", async () => {
    const adapter = makeAdapter();
    const queue = new OperationQueue(adapter, makeLogger());
    const validPlan = minimalRenamePlan();

    await expect(queue.startRename(" ", validPlan)).rejects.toThrow(
      "Connection id must not be empty",
    );
    await expect(queue.startRename(connectionId, undefined)).rejects.toThrow(
      "Rename plan must be an object",
    );

    expect(queue.reports).toHaveLength(0);
    expect(adapter.headObject).not.toHaveBeenCalled();
    expect(adapter.copyObject).not.toHaveBeenCalled();
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
  });

  it("moves objects by copying before deleting originals", async () => {
    const adapter = makeAdapter();
    const queue = new OperationQueue(adapter, makeLogger());
    const plan: RenamePlan = {
      operation: "move",
      sourceBucket: "source",
      destinationBucket: "dest",
      items: [
        {
          sourceKey: "old/a.txt",
          destinationKey: "new/a.txt",
          size: 6 * 1024 * 1024 * 1024,
          deleteOriginalAfterCopy: true,
        },
      ],
      remoteConflictPolicy: "cancel",
      requiresMultipartCopy: true,
      warning: "copy then delete",
    };

    const report = await queue.startRename(connectionId, plan);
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
    expect(adapter.deleteObjects).toHaveBeenCalledWith(
      connectionId,
      "source",
      ["old/a.txt"],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(queue.reports[0]?.details[0]?.message).toContain("Copied destination");
  });
});
