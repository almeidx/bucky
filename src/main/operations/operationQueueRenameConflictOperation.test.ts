/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import { OperationQueue } from "./operationQueue.js";
import {
  connectionId,
  makeAdapter,
  makeLogger,
  waitForReport,
} from "./operationQueueRenameTestHarness.js";

describe("operationQueue rename conflict operation", () => {
  it("skips rename items when remote destinations exist and skip policy is selected", async () => {
    const adapter = makeAdapter({
      headObject: vi.fn(async () => ({
        bucket: "dest",
        key: "new/a.txt",
        escapedKey: "new/a.txt",
        s3Uri: "s3://dest/new/a.txt",
        metadata: {},
      })),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "skip",
      items: [
        {
          sourceKey: "old/a.txt",
          destinationKey: "new/a.txt",
          deleteOriginalAfterCopy: true,
        },
      ],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });
    await waitForReport(queue, report.id);

    expect(adapter.copyObject).not.toHaveBeenCalled();
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports[0]?.details[0]).toEqual(
      expect.objectContaining({
        status: "skipped",
        message: "Destination already exists; original was left untouched.",
      }),
    );
  });

  it("cancels rename before copy when remote destination exists and cancel policy is selected", async () => {
    const adapter = makeAdapter({
      headObject: vi.fn(async () => ({
        bucket: "dest",
        key: "new/a.txt",
        escapedKey: "new/a.txt",
        s3Uri: "s3://dest/new/a.txt",
        metadata: {},
      })),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "cancel",
      items: [
        {
          sourceKey: "old/a.txt",
          destinationKey: "new/a.txt",
          deleteOriginalAfterCopy: true,
        },
      ],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });
    await waitForReport(queue, report.id);

    expect(adapter.copyObject).not.toHaveBeenCalled();
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "canceled",
        canceled: 1,
      }),
    );
  });

  it("fails closed with a per-object detail when a rename destination check is denied", async () => {
    const adapter = makeAdapter({
      headObject: vi.fn(async () => {
        throw {
          name: "AccessDenied",
          message: "Access denied",
          $metadata: { httpStatusCode: 403, requestId: "REQ-HEAD" },
        };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [
        {
          sourceKey: "old/a.txt",
          destinationKey: "new/a.txt",
          deleteOriginalAfterCopy: true,
        },
      ],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });
    await waitForReport(queue, report.id);

    expect(adapter.copyObject).not.toHaveBeenCalled();
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "failed",
        failed: 1,
      }),
    );
    expect(queue.reports[0]?.details[0]).toEqual(
      expect.objectContaining({
        key: "old/a.txt",
        targetKey: "new/a.txt",
        status: "failed",
        message: expect.stringContaining("Could not check destination before move"),
        error: expect.objectContaining({
          category: "access-denied",
          providerRequestId: "REQ-HEAD",
        }),
      }),
    );
  });

  it("overwrites rename destinations only after copy succeeds", async () => {
    const adapter = makeAdapter({
      headObject: vi.fn(async () => ({
        bucket: "dest",
        key: "new/a.txt",
        escapedKey: "new/a.txt",
        s3Uri: "s3://dest/new/a.txt",
        metadata: {},
      })),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [
        {
          sourceKey: "old/a.txt",
          destinationKey: "new/a.txt",
          deleteOriginalAfterCopy: true,
        },
      ],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });
    await waitForReport(queue, report.id);

    expect(adapter.copyObject).toHaveBeenCalled();
    expect(adapter.deleteObjects).toHaveBeenCalledWith(
      connectionId,
      "source",
      ["old/a.txt"],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(queue.reports[0]?.details[0]?.status).toBe("succeeded");
  });
});
