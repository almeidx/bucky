/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import { connectionConcurrency } from "../../shared/modelDefaults.js";
import type { ConnectionId, OperationReport } from "../../shared/types.js";
import { OperationQueue } from "./operationQueue.js";
import {
  makeAdapter,
  makeLogger,
  waitForCondition,
  waitForReport,
} from "./operationQueueSimpleWriteTestHarness.js";

const connectionId = "conn" as ConnectionId;
const abortOptions = expect.objectContaining({ abortSignal: expect.any(AbortSignal) });

function accessDeniedPutTags() {
  return vi.fn(async () => {
    throw {
      name: "AccessDenied",
      message: "Access denied",
      $metadata: { httpStatusCode: 403 },
    };
  });
}

function tagEditInput(key: string) {
  return { connectionId, bucket: "bucket", key, tags: { env: "prod" } };
}

function expectCanceledBeforeStart(report: OperationReport | undefined, key: string): void {
  expect(report).toEqual(
    expect.objectContaining({
      status: "canceled",
      canceled: 1,
      failed: 0,
    }),
  );
  expect(report?.details[0]).toEqual(
    expect.objectContaining({
      key,
      status: "canceled",
      message: "Canceled before operation started.",
    }),
  );
}

describe("operationQueue simple write operation", () => {
  it("queues tag edits and metadata rewrites as operation reports", async () => {
    const adapter = makeAdapter();
    const queue = new OperationQueue(adapter, makeLogger());

    const tagReport = await queue.startTagEdit(tagEditInput("manifest.json"));
    const metadataReport = await queue.startMetadataRewrite({
      connectionId,
      bucket: "bucket",
      key: "manifest.json",
      contentType: "application/json",
      contentDisposition: 'attachment; filename="manifest.json"',
      contentEncoding: "gzip",
      cacheControl: "max-age=3600",
      userMetadata: {},
    });

    await waitForReport(queue, tagReport.id);
    await waitForReport(queue, metadataReport.id);

    expect(adapter.putTags).toHaveBeenCalledWith(
      connectionId,
      "bucket",
      "manifest.json",
      { env: "prod" },
      abortOptions,
    );
    expect(adapter.rewriteMetadata).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionId,
        bucket: "bucket",
        key: "manifest.json",
        contentType: "application/json",
        contentDisposition: 'attachment; filename="manifest.json"',
        contentEncoding: "gzip",
        cacheControl: "max-age=3600",
        userMetadata: {},
        abortSignal: expect.any(AbortSignal),
      }),
    );
  });

  it("retries failed tag edits and metadata rewrites from live report context", async () => {
    let tagAttempts = 0;
    let metadataAttempts = 0;
    const adapter = makeAdapter({
      putTags: vi.fn(async () => {
        tagAttempts += 1;
        if (tagAttempts === 1) {
          throw {
            name: "AccessDenied",
            message: "Access denied",
            $metadata: { httpStatusCode: 403 },
          };
        }
      }),
      rewriteMetadata: vi.fn(async () => {
        metadataAttempts += 1;
        if (metadataAttempts === 1) {
          throw {
            name: "InvalidObjectState",
            message: "Restore first",
            $metadata: { httpStatusCode: 403 },
          };
        }
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const tagReport = await queue.startTagEdit({
      connectionId: " conn ",
      bucket: " bucket ",
      key: " manifest.json ",
      tags: { env: "prod" },
    });
    await waitForReport(queue, tagReport.id);
    expect(queue.reports[0]).toEqual(expect.objectContaining({ retryable: true }));

    const tagRetry = await queue.retryOperation(tagReport.id);
    await waitForReport(queue, tagRetry.id);
    expect(adapter.putTags).toHaveBeenNthCalledWith(
      2,
      connectionId,
      "bucket",
      " manifest.json ",
      { env: "prod" },
      abortOptions,
    );
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({ kind: "tag-edit", status: "succeeded" }),
    );

    const metadataReport = await queue.startMetadataRewrite({
      connectionId: " conn ",
      bucket: " bucket ",
      key: " manifest.json ",
      contentType: " application/json ",
      userMetadata: { "x-amz-meta-owner": "ops" },
    });
    await waitForReport(queue, metadataReport.id);
    expect(queue.reports[0]).toEqual(expect.objectContaining({ retryable: true }));

    const metadataRetry = await queue.retryOperation(metadataReport.id);
    await waitForReport(queue, metadataRetry.id);
    expect(adapter.rewriteMetadata).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        connectionId,
        bucket: "bucket",
        key: " manifest.json ",
        contentType: "application/json",
        userMetadata: { owner: "ops" },
        abortSignal: expect.any(AbortSignal),
      }),
    );
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({ kind: "metadata-rewrite", status: "succeeded" }),
    );
  });

  it("rejects malformed tag and metadata write inputs before provider calls", async () => {
    const adapter = makeAdapter();
    const queue = new OperationQueue(adapter, makeLogger());

    await expect(queue.startMetadataRewrite(undefined)).rejects.toThrow(
      "Metadata rewrite input must be an object",
    );
    await expect(queue.startTagEdit(undefined)).rejects.toThrow("Tag edit input must be an object");

    expect(adapter.putTags).not.toHaveBeenCalled();
    expect(adapter.rewriteMetadata).not.toHaveBeenCalled();
    expect(queue.reports).toHaveLength(0);
  });
});

describe("operationQueue simple write cancellation", () => {
  it.each([
    {
      name: "reports aborts as canceled when the provider honours the signal",
      throwsOnAbort: true,
      expectedReport: expect.objectContaining({
        status: "canceled",
        canceled: 1,
        failed: 0,
      }),
      expectedDetail: expect.objectContaining({
        key: "manifest.json",
        status: "canceled",
        message: "Canceled before operation finished.",
      }),
    },
    {
      name: "reports success when the provider ignores abort and completes",
      throwsOnAbort: false,
      expectedReport: expect.objectContaining({
        status: "succeeded",
        succeeded: 1,
        canceled: 0,
        failed: 0,
      }),
      expectedDetail: expect.objectContaining({
        key: "manifest.json",
        status: "succeeded",
        message: "Tags updated.",
      }),
    },
  ])("$name", async ({ throwsOnAbort, expectedReport, expectedDetail }) => {
    const startGate = Promise.withResolvers<void>();
    const releaseGate = Promise.withResolvers<void>();
    let tagSignal: AbortSignal | undefined;
    const adapter = makeAdapter({
      putTags: vi.fn(async (_connectionId, _bucket, _key, _tags, options) => {
        tagSignal = options?.abortSignal;
        startGate.resolve();
        await releaseGate.promise;
        if (throwsOnAbort && tagSignal?.aborted) {
          throw new DOMException("The operation was aborted.", "AbortError");
        }
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startTagEdit(tagEditInput("manifest.json"));

    await startGate.promise;
    queue.cancelOperation(report.id);
    expect(tagSignal?.aborted).toBe(true);
    releaseGate.resolve();
    await waitForReport(queue, report.id);

    expect(queue.reports[0]).toEqual(expectedReport);
    expect(queue.reports[0]?.details[0]).toEqual(expectedDetail);
  });

  it("cancels simple write operations from the running notification before provider calls", async () => {
    const adapter = makeAdapter({
      putTags: vi.fn(async () => {
        throw new Error("Provider write should not start after immediate cancellation.");
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    let canceled = false;
    queue.onChange(() => {
      const report = queue.reports.find((item) => item.summary === "Tag edit queued.");
      if (!canceled && report?.status === "running") {
        canceled = true;
        queue.cancelOperation(report.id);
      }
    });

    const report = await queue.startTagEdit(tagEditInput("immediate-cancel.json"));
    await waitForReport(queue, report.id);

    expect(adapter.putTags).not.toHaveBeenCalled();
    expectCanceledBeforeStart(
      queue.reports.find((item) => item.id === report.id),
      "immediate-cancel.json",
    );
  });

  it("does not start queued simple write operations after cancellation", async () => {
    const releaseGate = Promise.withResolvers<void>();
    const activeKeys = new Set<string>();
    const adapter = makeAdapter({
      putTags: vi.fn(async (_connectionId, _bucket, key) => {
        if (key === "queued.json") {
          throw new Error("Queued write should not start.");
        }
        activeKeys.add(key);
        await releaseGate.promise;
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    const activeReports = await Promise.all(
      Array.from({ length: connectionConcurrency() }, (_item, index) =>
        queue.startTagEdit(tagEditInput(`active-${index}.json`)),
      ),
    );
    await waitForCondition(() => activeKeys.size === connectionConcurrency());

    const queuedReport = await queue.startTagEdit(tagEditInput("queued.json"));
    queue.cancelOperation(queuedReport.id);
    releaseGate.resolve();

    await Promise.all(activeReports.map((report) => waitForReport(queue, report.id)));
    await waitForReport(queue, queuedReport.id);

    expect(adapter.putTags).not.toHaveBeenCalledWith(
      connectionId,
      "bucket",
      "queued.json",
      expect.anything(),
      expect.anything(),
    );
    expectCanceledBeforeStart(
      queue.reports.find((report) => report.id === queuedReport.id),
      "queued.json",
    );
  });

  it("cancels simple write operations from the queued notification before running", async () => {
    const adapter = makeAdapter({
      putTags: vi.fn(async () => {
        throw new Error("Provider write should not start after queued cancellation.");
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    let canceled = false;
    queue.onChange(() => {
      const report = queue.reports.find((item) => item.summary === "Tag edit queued.");
      if (!canceled && report?.status === "queued") {
        canceled = true;
        queue.cancelOperation(report.id);
      }
    });

    const report = await queue.startTagEdit(tagEditInput("queued-notification-cancel.json"));
    await waitForReport(queue, report.id);

    expect(adapter.putTags).not.toHaveBeenCalled();
    expectCanceledBeforeStart(
      queue.reports.find((item) => item.id === report.id),
      "queued-notification-cancel.json",
    );
  });
});

describe("operationQueue simple write failure", () => {
  it("keeps operation-specific access-denied hints in simple operation details", async () => {
    const adapter = makeAdapter({ putTags: accessDeniedPutTags() });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startTagEdit(tagEditInput("manifest.json"));

    await waitForReport(queue, report.id);

    expect(queue.reports[0]?.details[0]?.error?.hint).toContain("s3:PutObjectTagging");
  });

  it("emits simple write terminal failures only after failed details are attached", async () => {
    const adapter = makeAdapter({ putTags: accessDeniedPutTags() });
    const queue = new OperationQueue(adapter, makeLogger());
    const snapshots: OperationReport[] = [];
    queue.onChange(() => {
      const report = queue.reports[0];
      if (report) {
        snapshots.push(structuredClone(report));
      }
    });

    const report = await queue.startTagEdit(tagEditInput("manifest.json"));

    await waitForReport(queue, report.id);

    const terminalSnapshots = snapshots.filter(
      (snapshot) => snapshot.id === report.id && snapshot.status === "failed",
    );
    expect(terminalSnapshots.length).toBeGreaterThan(0);
    expect(terminalSnapshots).toEqual(
      terminalSnapshots.map(() =>
        expect.objectContaining({
          failed: 1,
          retryable: true,
          details: [
            expect.objectContaining({
              key: "manifest.json",
              status: "failed",
              error: expect.objectContaining({ category: "access-denied" }),
            }),
          ],
        }),
      ),
    );
  });

  it("reports restore-first guidance for archive metadata rewrite failures", async () => {
    const adapter = makeAdapter({
      rewriteMetadata: vi.fn(async () => {
        throw {
          name: "InvalidObjectState",
          message: "The operation is not valid for the object's storage class",
          $metadata: { httpStatusCode: 403, requestId: "REQ-ARCHIVE" },
        };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startMetadataRewrite({
      connectionId,
      bucket: "bucket",
      key: "archive.bin",
      contentType: "application/octet-stream",
      userMetadata: {},
    });

    await waitForReport(queue, report.id);

    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "failed",
        failed: 1,
      }),
    );
    expect(queue.reports[0]?.details[0]).toEqual(
      expect.objectContaining({
        key: "archive.bin",
        status: "failed",
        error: expect.objectContaining({
          category: "invalid-object-state",
          providerRequestId: "REQ-ARCHIVE",
          hint: expect.stringContaining("Restore Glacier or Deep Archive objects"),
        }),
      }),
    );
  });
});
