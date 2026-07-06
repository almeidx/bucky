/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import { OperationQueue } from "./operationQueue.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import {
  connectionId,
  makeAdapter,
  makeLogger,
  nextTick,
  waitForReport,
} from "./operationQueueDownloadValidationTestHarness.js";

describe("operationQueue download destination validation operation", () => {
  it("fails downloads without a destination and logs the normalized error", async () => {
    const logger = makeLogger();
    const adapter = makeAdapter();
    const queue = new OperationQueue(adapter, logger);

    const report = await queue.startDownload({
      connectionId,
      bucket: "bucket",
      keys: ["file.txt"],
      prefixes: [],
      conflictPolicy: "overwrite",
    });

    await waitForReport(queue, report.id);

    expect(queue.reports[0]?.status).toBe("failed");
    expect(logger.warn).toHaveBeenCalledWith(
      "Operation failed: download",
      expect.objectContaining({ message: "No download destination selected." }),
    );
    vi.mocked(logger.warn).mockClear();

    const blankDestinationReport = await queue.startDownload({
      connectionId,
      bucket: "bucket",
      keys: ["blank.txt"],
      prefixes: [],
      destination: "   ",
      conflictPolicy: "overwrite",
    });

    await waitForReport(queue, blankDestinationReport.id);

    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "failed",
        summary: "No download destination selected.",
      }),
    );
    expect(logger.warn).toHaveBeenCalledWith(
      "Operation failed: download",
      expect.objectContaining({ message: "No download destination selected." }),
    );
    expect(adapter.headObject).not.toHaveBeenCalled();
  });

  it("keeps failed reports terminal when operation failure logging fails", async () => {
    const logger = makeLogger();
    const logError = new Error("log directory missing");
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    vi.mocked(logger.warn).mockRejectedValueOnce(logError);
    const queue = new OperationQueue(makeAdapter(), logger);
    try {
      process.on("unhandledRejection", onUnhandled);

      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, report.id);
      await nextTick();

      expect(queue.reports[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          summary: "No download destination selected.",
        }),
      );
      expect(logger.warn).toHaveBeenCalledWith(
        "Operation failed: download",
        expect.objectContaining({ message: "No download destination selected." }),
      );
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("rejects exact file destinations for prefix or batch downloads before provider calls", async () => {
    const logger = makeLogger();
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send: vi.fn() },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, logger);

    const report = await queue.startDownload({
      connectionId,
      bucket: "bucket",
      keys: ["file.txt"],
      prefixes: ["prefix/"],
      destination: "/tmp/bucky-downloads/file.txt",
      destinationKind: "file",
      conflictPolicy: "overwrite",
    });

    await waitForReport(queue, report.id);

    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "failed",
        summary: "Exact file destinations are only valid for a single object download.",
      }),
    );
    expect(adapter.listObjectsRecursive).not.toHaveBeenCalled();
    expect(adapter.bundle).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledWith(
      "Operation failed: download",
      expect.objectContaining({
        message: "Exact file destinations are only valid for a single object download.",
      }),
    );
  });
});
