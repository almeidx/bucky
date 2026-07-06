/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import type { Logger } from "../logging/logger.js";
import { OperationQueue } from "./operationQueue.js";
import {
  connectionId,
  makeAdapter,
  makeLogger,
  waitForReport,
} from "./operationQueueDeleteTestHarness.js";

describe("operationQueue delete failure operation", () => {
  it("fails recursive delete listing errors without flushing pending keys", async () => {
    const warn = vi.fn(async () => undefined);
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(async function* () {
        yield { key: "prefix/a.txt" };
        throw new Error("listing failed");
      }),
      deleteObjects: vi.fn(async () => {
        throw new Error("delete should not start after listing failure");
      }),
    });
    const queue = new OperationQueue(adapter, { warn } as unknown as Logger);

    const report = await queue.startDelete({
      connectionId,
      bucket: "bucket",
      keys: [],
      prefixes: ["prefix/"],
    });
    await waitForReport(queue, report.id);

    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports.find((item) => item.id === report.id)).toEqual(
      expect.objectContaining({
        status: "failed",
        succeeded: 0,
        failed: 1,
        canceled: 0,
        details: [],
        summary: "listing failed",
      }),
    );
    expect(warn).toHaveBeenCalledWith(
      "Operation failed: delete",
      expect.objectContaining({ message: "listing failed" }),
    );
  });

  it("records per-key delete failures returned by a partial S3 batch", async () => {
    const adapter = makeAdapter({
      deleteObjects: vi.fn(async (_connectionId, _bucket, keys: string[]) =>
        keys.map((key) =>
          key === "blocked.txt"
            ? {
                key,
                status: "failed" as const,
                message: "The provider denied delete.",
                error: {
                  category: "access-denied" as const,
                  title: "Permission denied",
                  message: "The provider denied delete.",
                  hint: "Check that the credentials allow s3:DeleteObject for the selected key or prefix.",
                },
              }
            : {
                key,
                status: "succeeded" as const,
                message: "Deleted current version.",
              },
        ),
      ),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startDelete({
      connectionId,
      bucket: "bucket",
      keys: ["ok.txt", "blocked.txt"],
      prefixes: [],
    });

    await waitForReport(queue, report.id);

    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "failed",
        succeeded: 1,
        failed: 1,
      }),
    );
    expect(queue.reports[0]?.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: "blocked.txt",
          status: "failed",
          error: expect.objectContaining({ category: "access-denied" }),
        }),
      ]),
    );
  });

  it("records per-key delete failures when a delete batch is rejected", async () => {
    const adapter = makeAdapter({
      deleteObjects: vi.fn(async () => {
        throw {
          name: "AccessDenied",
          message: "Access denied",
          $metadata: { httpStatusCode: 403, requestId: "REQ-DELETE" },
        };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startDelete({
      connectionId,
      bucket: "bucket",
      keys: ["a.txt", "b.txt"],
      prefixes: [],
    });

    await waitForReport(queue, report.id);

    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "failed",
        succeeded: 0,
        failed: 2,
      }),
    );
    expect(queue.reports[0]?.summary).toContain("2 failed");
    expect(queue.reports[0]?.details).toEqual([
      expect.objectContaining({
        key: "a.txt",
        status: "failed",
        error: expect.objectContaining({
          category: "access-denied",
          providerRequestId: "REQ-DELETE",
          hint: expect.stringContaining("s3:DeleteObject"),
        }),
      }),
      expect.objectContaining({
        key: "b.txt",
        status: "failed",
        error: expect.objectContaining({
          category: "access-denied",
          providerRequestId: "REQ-DELETE",
        }),
      }),
    ]);
  });
});
