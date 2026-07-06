/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { OperationQueue } from "./operationQueue.js";
import { makeAdapter, makeLogger, waitForReport } from "./operationQueueSimpleWriteTestHarness.js";

const connectionId = "conn" as ConnectionId;

describe("operationQueue simple write operation", () => {
  it("queues tag edits and metadata rewrites as operation reports", async () => {
    const adapter = makeAdapter();
    const queue = new OperationQueue(adapter, makeLogger());

    const tagReport = await queue.startTagEdit({
      connectionId,
      bucket: "bucket",
      key: "manifest.json",
      tags: { env: "prod" },
    });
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
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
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
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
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
});
