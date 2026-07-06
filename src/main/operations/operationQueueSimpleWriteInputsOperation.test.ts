import { describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { OperationQueue } from "./operationQueue.js";
import { makeAdapter, makeLogger, waitForReport } from "./operationQueueSimpleWriteTestHarness.js";

const connectionId = "conn" as ConnectionId;

describe("operationQueue simple write input operation", () => {
  it("normalizes tag and metadata write inputs before provider calls", async () => {
    const adapter = makeAdapter();
    const queue = new OperationQueue(adapter, makeLogger());

    const tagReport = await queue.startTagEdit({
      connectionId: " conn ",
      bucket: " bucket ",
      key: " manifest.json ",
      tags: { env: "prod" },
    });
    const metadataReport = await queue.startMetadataRewrite({
      connectionId: " conn ",
      bucket: " bucket ",
      key: " manifest.json ",
      storageClass: " STANDARD ",
      contentType: " application/json ",
      contentDisposition: 42,
      contentEncoding: " ",
      cacheControl: " max-age=3600 ",
      userMetadata: { " x-amz-meta-owner ": "ops" },
    });

    await waitForReport(queue, tagReport.id);
    await waitForReport(queue, metadataReport.id);

    expect(adapter.putTags).toHaveBeenCalledWith(
      connectionId,
      "bucket",
      " manifest.json ",
      { env: "prod" },
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(adapter.rewriteMetadata).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionId,
        bucket: "bucket",
        key: " manifest.json ",
        storageClass: "STANDARD",
        contentType: "application/json",
        contentDisposition: undefined,
        contentEncoding: undefined,
        cacheControl: "max-age=3600",
        userMetadata: { owner: "ops" },
      }),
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
