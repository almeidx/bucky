/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import type { ConnectionId, OperationReport } from "../../shared/types.js";
import { OperationQueue } from "./operationQueue.js";
import { makeAdapter, makeLogger, waitForReport } from "./operationQueueSimpleWriteTestHarness.js";

const connectionId = "conn" as ConnectionId;

describe("operationQueue simple write failure operation", () => {
  it("keeps operation-specific access-denied hints in simple operation details", async () => {
    const adapter = makeAdapter({
      putTags: vi.fn(async () => {
        throw {
          name: "AccessDenied",
          message: "Access denied",
          $metadata: { httpStatusCode: 403 },
        };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startTagEdit({
      connectionId,
      bucket: "bucket",
      key: "manifest.json",
      tags: { env: "prod" },
    });

    await waitForReport(queue, report.id);

    expect(queue.reports[0]?.details[0]?.error?.hint).toContain("s3:PutObjectTagging");
  });

  it("emits simple write terminal failures only after failed details are attached", async () => {
    const adapter = makeAdapter({
      putTags: vi.fn(async () => {
        throw {
          name: "AccessDenied",
          message: "Access denied",
          $metadata: { httpStatusCode: 403 },
        };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    const snapshots: OperationReport[] = [];
    queue.onChange(() => {
      const report = queue.reports[0];
      if (report) {
        snapshots.push(structuredClone(report));
      }
    });

    const report = await queue.startTagEdit({
      connectionId,
      bucket: "bucket",
      key: "manifest.json",
      tags: { env: "prod" },
    });

    await waitForReport(queue, report.id);

    const terminalSnapshots = snapshots.filter(
      (snapshot) => snapshot.id === report.id && snapshot.status === "failed",
    );
    expect(terminalSnapshots.length).toBeGreaterThan(0);
    for (const snapshot of terminalSnapshots) {
      expect(snapshot).toEqual(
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
      );
    }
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
