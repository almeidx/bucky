/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import type { ConnectionId, RenamePlan, RenamePlanItem } from "../../shared/types.js";
import type { Logger } from "../logging/logger.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import { OperationQueue } from "./operationQueue.js";
import {
  connectionId,
  makeAdapter,
  makeLogger,
  minimalRenamePlan,
  waitForReport,
} from "./operationQueueRenameTestHarness.js";

const abortOptions = expect.objectContaining({ abortSignal: expect.any(AbortSignal) });

function renamePlan(overrides: Partial<RenamePlan> = {}): Partial<RenamePlan> {
  return {
    sourceBucket: "source",
    destinationBucket: "dest",
    remoteConflictPolicy: "overwrite",
    items: [{ sourceKey: "old/a.txt", destinationKey: "new/a.txt", deleteOriginalAfterCopy: true }],
    requiresMultipartCopy: false,
    warning: "copy then delete",
    ...overrides,
  };
}

function prefixRenamePlan(overrides: Partial<RenamePlan> = {}): Partial<RenamePlan> {
  return renamePlan({
    items: [],
    prefixItems: [{ sourcePrefix: "old/", destinationPrefix: "new/" }],
    ...overrides,
  });
}

function existingDestinationHead() {
  return vi.fn(async () => ({
    bucket: "dest",
    key: "new/a.txt",
    escapedKey: "new/a.txt",
    s3Uri: "s3://dest/new/a.txt",
    metadata: {},
  }));
}

function failFirstCopyFor(sourceKey: string) {
  let firstFailure = true;
  return vi.fn(async (input: { sourceKey: string }) => {
    if (input.sourceKey === sourceKey && firstFailure) {
      firstFailure = false;
      throw {
        name: "AccessDenied",
        message: "Access denied",
        $metadata: { httpStatusCode: 403 },
      };
    }
  });
}

function prefixListing() {
  return vi.fn(async function* (
    _connectionId: ConnectionId,
    _bucket: string,
    _prefix: string,
    _options: { abortSignal?: AbortSignal },
  ) {
    yield { key: "old/a.txt", size: 100 };
    yield { key: "old/nested/b.txt", size: 200 };
  });
}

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
      abortOptions,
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
      abortOptions,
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

  it.each([
    {
      operation: "move" as const,
      item: {
        sourceKey: "api/meta.json",
        destinationKey: "api/schema.json",
        size: 42,
        deleteOriginalAfterCopy: true,
      } satisfies RenamePlanItem,
      destinationBucket: "source",
      destinationPrefix: "api/",
      warning:
        "S3 rename is copy followed by delete. The original is deleted only after its copy succeeds; partial failure may leave data in both places.",
      expectedHeadCalls: [[connectionId, "source", "api/schema.json", false, abortOptions]],
      expectedDeleteCalls: [[connectionId, "source", ["api/meta.json"], abortOptions]],
      expectedKind: "rename",
      expectedDetailMessage: "Copied destination, then deleted original.",
    },
    {
      operation: "copy" as const,
      item: {
        sourceKey: "old/a.txt",
        destinationKey: "new/a.txt",
        size: 6 * 1024 * 1024 * 1024,
        deleteOriginalAfterCopy: false,
      } satisfies RenamePlanItem,
      destinationBucket: "dest",
      destinationPrefix: undefined,
      warning: "copy without delete",
      expectedHeadCalls: [[connectionId, "dest", "new/a.txt", false, abortOptions]],
      expectedDeleteCalls: [],
      expectedKind: "copy",
      expectedDetailMessage: "Copied destination; original left untouched.",
    },
  ])(
    "$operation renames a single object to an exact destination key",
    async ({
      operation,
      item,
      destinationBucket,
      destinationPrefix,
      warning,
      expectedHeadCalls,
      expectedDeleteCalls,
      expectedKind,
      expectedDetailMessage,
    }) => {
      const adapter = makeAdapter();
      const queue = new OperationQueue(adapter, makeLogger());

      const report = await queue.startRename(connectionId, {
        operation,
        sourceBucket: "source",
        destinationBucket,
        destinationPrefix,
        remoteConflictPolicy: "cancel",
        items: [item],
        prefixItems: [],
        requiresMultipartCopy: item.size === undefined ? false : item.size > 5 * 1024 * 1024 * 1024,
        warning,
      });
      await waitForReport(queue, report.id);

      expect(vi.mocked(adapter.headObject).mock.calls).toEqual(expectedHeadCalls);
      expect(adapter.copyObject).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId,
          sourceBucket: "source",
          sourceKey: item.sourceKey,
          destinationBucket,
          destinationKey: item.destinationKey,
          size: item.size,
          abortSignal: expect.any(AbortSignal),
        }),
      );
      expect(vi.mocked(adapter.deleteObjects).mock.calls).toEqual(expectedDeleteCalls);
      expect(queue.reports[0]).toEqual(
        expect.objectContaining({
          kind: expectedKind,
          status: "succeeded",
          succeeded: 1,
          failed: 0,
        }),
      );
      expect(queue.reports[0]?.details[0]).toEqual(
        expect.objectContaining({ message: expectedDetailMessage, status: "succeeded" }),
      );
    },
  );

  it("reports precondition rename failures without deleting the original", async () => {
    const adapter = makeAdapter({
      copyObject: vi.fn(async () => {
        throw {
          name: "PreconditionFailed",
          message: "Object changed while copy preconditions were checked.",
          $metadata: { httpStatusCode: 412, requestId: "REQ-PRECONDITION" },
        };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, renamePlan());

    await waitForReport(queue, report.id);

    expect(adapter.copyObject).toHaveBeenCalled();
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "failed",
        succeeded: 0,
        failed: 1,
      }),
    );
    expect(queue.reports[0]?.details[0]).toEqual(
      expect.objectContaining({
        key: "old/a.txt",
        targetKey: "new/a.txt",
        status: "failed",
        error: expect.objectContaining({
          category: "precondition-failed",
          providerRequestId: "REQ-PRECONDITION",
          hint: expect.stringContaining("original untouched"),
        }),
      }),
    );
  });

  it("reports rename failures when destination copy succeeds but original delete fails", async () => {
    const adapter = makeAdapter({
      deleteObjects: vi.fn(async (_connectionId, _bucket, keys: string[]) =>
        keys.map((key) => ({
          key,
          status: "failed" as const,
          message: "The provider denied delete.",
          error: {
            category: "access-denied" as const,
            title: "Permission denied",
            message: "The provider denied delete.",
            hint: "Check that the credentials allow s3:DeleteObject for the selected key or prefix.",
          },
        })),
      ),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, renamePlan());

    await waitForReport(queue, report.id);

    expect(adapter.copyObject).toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "failed",
        succeeded: 0,
        failed: 1,
      }),
    );
    expect(queue.reports[0]?.details[0]).toEqual(
      expect.objectContaining({
        key: "old/a.txt",
        targetKey: "new/a.txt",
        status: "failed",
        message: expect.stringContaining("original delete failed"),
        error: expect.objectContaining({ category: "access-denied" }),
      }),
    );
  });

  it("retries rename items whose original delete threw after copy", async () => {
    let firstDeleteFailure = true;
    const adapter = makeAdapter({
      deleteObjects: vi.fn(async () => {
        if (firstDeleteFailure) {
          firstDeleteFailure = false;
          throw {
            name: "AccessDenied",
            message: "The provider denied delete.",
            $metadata: { httpStatusCode: 403, requestId: "REQ-DELETE" },
          };
        }
        return [];
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, renamePlan());

    await waitForReport(queue, report.id);

    const failedReport = queue.reports.find((item) => item.id === report.id);
    expect(failedReport).toEqual(
      expect.objectContaining({
        status: "failed",
        retryable: true,
        failed: 1,
      }),
    );
    expect(failedReport?.details[0]).toEqual(
      expect.objectContaining({
        key: "old/a.txt",
        targetKey: "new/a.txt",
        status: "failed",
        message: expect.stringContaining(
          "Copied destination, but original delete failed: The provider denied delete original after rename.",
        ),
        error: expect.objectContaining({
          category: "access-denied",
          providerRequestId: "REQ-DELETE",
        }),
      }),
    );

    const retryReport = await queue.retryOperation(report.id);
    await waitForReport(queue, retryReport.id);

    expect(adapter.copyObject).toHaveBeenCalledTimes(2);
    expect(adapter.deleteObjects).toHaveBeenCalledTimes(2);
    expect(queue.reports.find((item) => item.id === retryReport.id)).toEqual(
      expect.objectContaining({
        kind: "rename",
        status: "succeeded",
        succeeded: 1,
        failed: 0,
      }),
    );
  });
});

describe("operationQueue rename conflict operation", () => {
  it.each([
    {
      remoteConflictPolicy: "skip" as const,
      expectedReport: expect.objectContaining({ status: "skipped" }),
      expectedDetail: expect.objectContaining({
        status: "skipped",
        message: "Destination already exists; original was left untouched.",
      }),
    },
    {
      remoteConflictPolicy: "cancel" as const,
      expectedReport: expect.objectContaining({ status: "canceled", canceled: 1 }),
      expectedDetail: expect.objectContaining({ status: "canceled" }),
    },
  ])(
    "applies the $remoteConflictPolicy policy when the remote destination exists",
    async ({ remoteConflictPolicy, expectedReport, expectedDetail }) => {
      const adapter = makeAdapter({ headObject: existingDestinationHead() });
      const queue = new OperationQueue(adapter, makeLogger());

      const report = await queue.startRename(connectionId, renamePlan({ remoteConflictPolicy }));
      await waitForReport(queue, report.id);

      expect(adapter.copyObject).not.toHaveBeenCalled();
      expect(adapter.deleteObjects).not.toHaveBeenCalled();
      expect(queue.reports[0]).toEqual(expectedReport);
      expect(queue.reports[0]?.details[0]).toEqual(expectedDetail);
    },
  );

  it("overwrites rename destinations only after copy succeeds", async () => {
    const adapter = makeAdapter({ headObject: existingDestinationHead() });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(
      connectionId,
      renamePlan({ remoteConflictPolicy: "overwrite" }),
    );
    await waitForReport(queue, report.id);

    expect(adapter.copyObject).toHaveBeenCalled();
    expect(adapter.deleteObjects).toHaveBeenCalledWith(
      connectionId,
      "source",
      ["old/a.txt"],
      abortOptions,
    );
    expect(queue.reports[0]?.details[0]?.status).toBe("succeeded");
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

    const report = await queue.startRename(connectionId, renamePlan());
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
});

describe("operationQueue rename retry operation", () => {
  it.each([
    {
      name: "known sizes",
      failingKey: "old/a.txt",
      items: [
        {
          sourceKey: "old/a.txt",
          destinationKey: "new/a.txt",
          size: 6 * 1024 * 1024 * 1024,
          deleteOriginalAfterCopy: true,
        },
        {
          sourceKey: "old/b.txt",
          destinationKey: "new/b.txt",
          size: 20,
          deleteOriginalAfterCopy: true,
        },
      ] satisfies RenamePlanItem[],
      requiresMultipartCopy: true,
      retryCopyCallIndex: 3,
      retryCopyCallMatch: {
        sourceKey: "old/a.txt",
        destinationKey: "new/a.txt",
        size: 6 * 1024 * 1024 * 1024,
      },
      retryCopyCallHasSize: true,
      expectedCopyCountsBySource: [
        ["old/a.txt", 2],
        ["old/b.txt", 1],
      ] as [string, number][],
    },
    {
      name: "unknown sizes",
      failingKey: "old/unknown-size.txt",
      items: [
        {
          sourceKey: "old/unknown-size.txt",
          destinationKey: "new/unknown-size.txt",
          deleteOriginalAfterCopy: true,
        },
      ] satisfies RenamePlanItem[],
      requiresMultipartCopy: false,
      retryCopyCallIndex: 2,
      retryCopyCallMatch: {
        sourceKey: "old/unknown-size.txt",
        destinationKey: "new/unknown-size.txt",
      },
      retryCopyCallHasSize: false,
      expectedCopyCountsBySource: [["old/unknown-size.txt", 2]] as [string, number][],
    },
  ])(
    "retries only failed rename report items with $name",
    async ({
      failingKey,
      items,
      requiresMultipartCopy,
      retryCopyCallIndex,
      retryCopyCallMatch,
      retryCopyCallHasSize,
      expectedCopyCountsBySource,
    }) => {
      const adapter = makeAdapter({ copyObject: failFirstCopyFor(failingKey) });
      const queue = new OperationQueue(adapter, makeLogger());

      const report = await queue.startRename(
        connectionId,
        renamePlan({ items, requiresMultipartCopy }),
      );
      await waitForReport(queue, report.id);
      expect(queue.reports[0]).toEqual(expect.objectContaining({ retryable: true }));

      const retryReport = await queue.retryOperation(report.id);
      await waitForReport(queue, retryReport.id);

      expect(adapter.copyObject).toHaveBeenNthCalledWith(
        retryCopyCallIndex,
        expect.objectContaining(retryCopyCallMatch),
      );
      const copyCalls = vi.mocked(adapter.copyObject).mock.calls;
      const retryCopyInput = copyCalls[retryCopyCallIndex - 1]?.[0] as object | undefined;
      expect(retryCopyInput !== undefined && "size" in retryCopyInput).toBe(retryCopyCallHasSize);
      expect(
        expectedCopyCountsBySource.map(([sourceKey]) => [
          sourceKey,
          copyCalls.filter(([input]) => (input as { sourceKey: string }).sourceKey === sourceKey)
            .length,
        ]),
      ).toEqual(expectedCopyCountsBySource);
      expect(adapter.deleteObjects).toHaveBeenLastCalledWith(
        connectionId,
        "source",
        [failingKey],
        abortOptions,
      );
      expect(queue.reports[0]).toEqual(
        expect.objectContaining({
          kind: "rename",
          status: "succeeded",
          succeeded: 1,
          failed: 0,
        }),
      );
      expect(queue.reports[0]).toEqual(expect.not.objectContaining({ retryable: true }));
    },
  );

  it("falls back to the plan operation when retrying stale rename details", async () => {
    const adapter = makeAdapter({ copyObject: failFirstCopyFor("old/stale.txt") });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(
      connectionId,
      renamePlan({
        operation: "move",
        items: [
          {
            sourceKey: "old/stale.txt",
            destinationKey: "new/stale.txt",
            deleteOriginalAfterCopy: true,
          },
        ],
      }),
    );
    await waitForReport(queue, report.id);
    const failed = queue.reports.find((item) => item.id === report.id);
    expect(failed).toEqual(expect.objectContaining({ status: "failed", retryable: true }));

    failed!.details[0] = {
      ...failed!.details[0]!,
      targetKey: "new/stale-retry.txt",
    };
    const retryReport = await queue.retryOperation(report.id);
    await waitForReport(queue, retryReport.id);

    expect(adapter.copyObject).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        sourceKey: "old/stale.txt",
        destinationKey: "new/stale-retry.txt",
      }),
    );
    expect(adapter.deleteObjects).toHaveBeenLastCalledWith(
      connectionId,
      "source",
      ["old/stale.txt"],
      abortOptions,
    );
  });

  it("rejects failed rename retry details without target keys before starting provider writes", async () => {
    const adapter = makeAdapter({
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

    const report = await queue.startRename(connectionId, renamePlan({ prefixItems: [] }));
    await waitForReport(queue, report.id);
    const failed = queue.reports.find((item) => item.id === report.id);
    expect(failed).toEqual(expect.objectContaining({ status: "failed", retryable: true }));
    const copyCallCount = vi.mocked(adapter.copyObject).mock.calls.length;

    delete failed!.details[0]!.targetKey;

    await expect(queue.retryOperation(report.id)).rejects.toThrow(
      "Rename report has no failed object moves to retry.",
    );
    expect(adapter.copyObject).toHaveBeenCalledTimes(copyCallCount);

    failed!.details[0]!.targetKey = "new/a.txt";
    const retryReport = await queue.retryOperation(report.id);
    await waitForReport(queue, retryReport.id);
    expect(adapter.copyObject).toHaveBeenCalledTimes(copyCallCount + 1);
  });
});

describe("operationQueue recursive prefix rename", () => {
  it("stops recursive prefix rename when the remote destination cancel policy trips", async () => {
    let yielded = 0;
    const listObjectsRecursive = vi.fn(async function* () {
      yielded += 1;
      yield { key: "old/a.txt", size: 100 };
      yielded += 1;
      yield { key: "old/b.txt", size: 200 };
    });
    const adapter = makeAdapter({
      listObjectsRecursive,
      headObject: existingDestinationHead(),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(
      connectionId,
      prefixRenamePlan({ remoteConflictPolicy: "cancel" }),
    );
    await waitForReport(queue, report.id);

    expect(yielded).toBe(1);
    expect(adapter.copyObject).not.toHaveBeenCalled();
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "canceled",
        canceled: 1,
      }),
    );
    expect(queue.reports[0]?.details).toEqual([
      expect.objectContaining({
        key: "old/a.txt",
        targetKey: "new/a.txt",
        status: "canceled",
        message: "Destination already exists; move canceled before copy.",
      }),
    ]);
  });

  it("skips recursive prefix rename objects outside the requested source prefix", async () => {
    const listObjectsRecursive = vi.fn(async function* () {
      yield { key: "old/a.txt", size: 100 };
      yield { key: "outside/b.txt", size: 200 };
    });
    const adapter = makeAdapter({ listObjectsRecursive });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(
      connectionId,
      prefixRenamePlan({ remoteConflictPolicy: "cancel" }),
    );
    await waitForReport(queue, report.id);

    expect(adapter.copyObject).toHaveBeenCalledTimes(1);
    expect(adapter.copyObject).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceKey: "old/a.txt",
        destinationKey: "new/a.txt",
        size: 100,
      }),
    );
    expect(adapter.copyObject).not.toHaveBeenCalledWith(
      expect.objectContaining({ sourceKey: "outside/b.txt" }),
    );
    expect(adapter.deleteObjects).toHaveBeenCalledTimes(1);
    expect(adapter.deleteObjects).toHaveBeenCalledWith(
      connectionId,
      "source",
      ["old/a.txt"],
      abortOptions,
    );
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "succeeded",
        succeeded: 1,
        failed: 0,
      }),
    );
    expect(queue.reports[0]?.details).toEqual([
      expect.objectContaining({
        key: "old/a.txt",
        targetKey: "new/a.txt",
        status: "succeeded",
      }),
      expect.objectContaining({
        key: "outside/b.txt",
        status: "skipped",
        message: "Skipped object outside the requested source prefix; original was left untouched.",
      }),
    ]);
    expect(queue.reports[0]?.summary).toContain("1 skipped");
  });

  it.each([
    {
      operation: "move" as const,
      remoteConflictPolicy: "cancel" as const,
      warning: "copy then delete",
      expectedDeleteCalls: [
        [connectionId, "source", ["old/a.txt"], abortOptions],
        [connectionId, "source", ["old/nested/b.txt"], abortOptions],
      ],
      expectedKind: "rename",
    },
    {
      operation: "copy" as const,
      remoteConflictPolicy: "overwrite" as const,
      warning: "copy without delete",
      expectedDeleteCalls: [],
      expectedKind: "copy",
    },
  ])(
    "$operation replaces the source prefix on every recursive object",
    async ({ operation, remoteConflictPolicy, warning, expectedDeleteCalls, expectedKind }) => {
      const listObjectsRecursive = prefixListing();
      const adapter = makeAdapter({ listObjectsRecursive });
      const queue = new OperationQueue(adapter, makeLogger());

      const report = await queue.startRename(
        connectionId,
        prefixRenamePlan({ operation, remoteConflictPolicy, warning }),
      );
      await waitForReport(queue, report.id);

      expect(listObjectsRecursive).toHaveBeenCalledWith(
        connectionId,
        "source",
        "old/",
        abortOptions,
      );
      expect(adapter.copyObject).toHaveBeenCalledTimes(2);
      expect(adapter.copyObject).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          sourceKey: "old/a.txt",
          destinationKey: "new/a.txt",
          size: 100,
        }),
      );
      expect(adapter.copyObject).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          sourceKey: "old/nested/b.txt",
          destinationKey: "new/nested/b.txt",
          size: 200,
        }),
      );
      expect(vi.mocked(adapter.deleteObjects).mock.calls).toEqual(expectedDeleteCalls);
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          kind: expectedKind,
          status: "succeeded",
          succeeded: 2,
          failed: 0,
        }),
      );
      expect(queue.reports[0]?.details).toEqual([
        expect.objectContaining({ key: "old/a.txt", targetKey: "new/a.txt" }),
        expect.objectContaining({ key: "old/nested/b.txt", targetKey: "new/nested/b.txt" }),
      ]);
    },
  );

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

    const report = await queue.startRename(connectionId, prefixRenamePlan());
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

    const report = await queue.startRename(
      connectionId,
      prefixRenamePlan({ remoteConflictPolicy: "cancel" }),
    );
    await waitForReport(queue, report.id);

    expect(adapter.deleteObjects).toHaveBeenCalledTimes(1);
    expect(adapter.deleteObjects).toHaveBeenCalledWith(
      connectionId,
      "source",
      ["old/b.txt"],
      abortOptions,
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
