/* oxlint-disable vitest/require-mock-type-parameters */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { connectionConcurrency } from "../../shared/modelDefaults.js";
import { OperationQueue } from "./operationQueue.js";
import type { Logger } from "../logging/logger.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import type { ConnectionId } from "../../shared/types.js";
import { waitForCondition, waitForReport } from "./operationQueueTestUtils.js";

const fsMock = vi.hoisted(() => ({
  lstat: vi.fn(),
  mkdir: vi.fn(),
  open: vi.fn(),
  opendir: vi.fn(),
  readdir: vi.fn(),
  rename: vi.fn(),
  rm: vi.fn(),
  stat: vi.fn(),
}));

vi.mock("node:fs/promises", () => fsMock);

const connectionId = "conn" as ConnectionId;

describe("OperationQueue upload discovery", () => {
  beforeEach(() => {
    fsMock.lstat.mockReset();
    fsMock.mkdir.mockReset();
    fsMock.open.mockReset();
    fsMock.opendir.mockReset();
    fsMock.readdir.mockReset();
    fsMock.rename.mockReset();
    fsMock.rm.mockReset();
    fsMock.stat.mockReset();
  });

  it("fails upload discovery before queueing when a file path has no remote basename", async () => {
    fsMock.lstat.mockResolvedValueOnce(fileStats(1));
    const adapter = makeAdapter({
      putObject: vi.fn(async () => {
        throw new Error("upload should not start with an empty key");
      }),
    });
    const logger = makeLogger();
    const queue = new OperationQueue(adapter, logger);

    const report = await queue.startUpload({
      connectionId,
      bucket: "bucket",
      prefix: "",
      paths: ["/"],
      conflictPolicy: "overwrite",
    });
    await waitForReport(queue, report.id);

    expect(fsMock.lstat).toHaveBeenCalledWith("/");
    expect(adapter.putObject).not.toHaveBeenCalled();
    expect(queue.transfers).toHaveLength(0);
    expect(queue.reports.find((item) => item.id === report.id)).toEqual(
      expect.objectContaining({
        status: "failed",
        succeeded: 0,
        failed: 1,
        canceled: 0,
        summary: "Upload object key must not be empty.",
      }),
    );
    expect(logger.warn).toHaveBeenCalledWith(
      "Operation failed: upload",
      expect.objectContaining({ message: "Upload object key must not be empty." }),
    );
  });

  it("bounds directory discovery before scheduling and closes it after cancellation", async () => {
    const held = Promise.withResolvers<void>();
    let discovered = 0;
    let directoryClosed = false;
    const entries = Array.from({ length: 2_000 }, (_, index) => ({
      name: `${index}.txt`,
      isDirectory: () => false,
      isFile: () => true,
    }));
    fsMock.readdir.mockResolvedValue(entries);
    fsMock.opendir.mockResolvedValue({
      async *[Symbol.asyncIterator]() {
        try {
          for (const entry of entries) {
            discovered += 1;
            yield entry;
          }
        } finally {
          directoryClosed = true;
        }
      },
    });
    fsMock.lstat.mockImplementation(async (path: string) =>
      path === "/upload" ? { isDirectory: () => true, isFile: () => false } : fileStats(1),
    );
    const adapter = makeAdapter({
      headObject: vi.fn(async () => {
        await held.promise;
        throw new Error("Canceled blocked upload");
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    const report = await queue.startUpload({
      connectionId,
      bucket: "bucket",
      prefix: "",
      paths: ["/upload"],
      conflictPolicy: "skip",
    });
    try {
      await waitForCondition(() => queue.transfers.length >= connectionConcurrency() * 2);
      await new Promise<void>((resolve) => setImmediate(resolve));
      expect(fsMock.lstat).toHaveBeenCalledTimes(connectionConcurrency() * 2 + 1);
      expect(discovered).toBe(connectionConcurrency() * 2);
      expect(queue.transfers).toHaveLength(connectionConcurrency() * 2);
      expect(adapter.headObject).toHaveBeenCalledTimes(connectionConcurrency());
    } finally {
      queue.cancelOperation(report.id);
      held.resolve();
      await waitForReport(queue, report.id);
    }
    expect(directoryClosed).toBe(true);
    expect(fsMock.readdir).not.toHaveBeenCalled();
    expect(adapter.putObject).not.toHaveBeenCalled();
    expect(queue.reports.find((item) => item.id === report.id)?.canceled).toBe(discovered);
  });

  it("resumes streamed discovery until every upload in a large directory settles", async () => {
    const count = 2_000;
    let discovered = 0;
    let maxOutstanding = 0;
    const adapter = makeAdapter();
    const queue = new OperationQueue(adapter, makeLogger());
    fsMock.lstat.mockImplementation(async (path: string) =>
      path === "/upload" ? { isDirectory: () => true, isFile: () => false } : fileStats(1),
    );
    fsMock.opendir.mockResolvedValue({
      async *[Symbol.asyncIterator]() {
        for (let index = 0; index < count; index += 1) {
          discovered += 1;
          const settled = queue.reports[0]?.itemCount ?? 0;
          maxOutstanding = Math.max(maxOutstanding, discovered - settled);
          yield {
            name: `${index}.txt`,
            isDirectory: () => false,
            isFile: () => true,
          };
        }
      },
    });

    const report = await queue.startUpload({
      connectionId,
      bucket: "bucket",
      prefix: "",
      paths: ["/upload"],
      conflictPolicy: "skip",
    });
    await waitForReport(queue, report.id);

    expect(discovered).toBe(count);
    expect(maxOutstanding).toBeLessThanOrEqual(connectionConcurrency() * 2);
    expect(adapter.headObject).toHaveBeenCalledTimes(count);
    expect(adapter.putObject).not.toHaveBeenCalled();
    expect(queue.reports.find((item) => item.id === report.id)).toEqual(
      expect.objectContaining({ status: "skipped", itemCount: count, failed: 0 }),
    );
  });

  it("drains scheduled uploads before reporting a later discovery error", async () => {
    const held = Promise.withResolvers<void>();
    let listingFailed = false;
    fsMock.lstat.mockImplementation(async (path: string) =>
      path === "/upload" ? { isDirectory: () => true, isFile: () => false } : fileStats(1),
    );
    fsMock.opendir.mockResolvedValue({
      async *[Symbol.asyncIterator]() {
        yield { name: "first.txt", isDirectory: () => false, isFile: () => true };
        listingFailed = true;
        throw new Error("Directory discovery failed");
      },
    });
    const logger = makeLogger();
    const adapter = makeAdapter({
      headObject: vi.fn(async () => {
        await held.promise;
        return {
          bucket: "bucket",
          key: "first.txt",
          escapedKey: "first.txt",
          s3Uri: "s3://bucket/first.txt",
          metadata: {},
        };
      }),
    });
    const queue = new OperationQueue(adapter, logger);
    const report = await queue.startUpload({
      connectionId,
      bucket: "bucket",
      prefix: "",
      paths: ["/upload"],
      conflictPolicy: "skip",
    });
    try {
      await waitForCondition(() => listingFailed && queue.transfers[0]?.status === "running");
      expect(queue.reports.find((item) => item.id === report.id)?.status).toBe("running");
      expect(logger.warn).not.toHaveBeenCalled();
    } finally {
      held.resolve();
      await waitForReport(queue, report.id);
    }
    expect(queue.reports.find((item) => item.id === report.id)).toEqual(
      expect.objectContaining({
        status: "failed",
        itemCount: 1,
        failed: 1,
        summary: "Directory discovery failed",
      }),
    );
    expect(queue.transfers[0]?.status).toBe("skipped");
  });
});

interface StatsLike {
  isDirectory(): boolean;
  isFile(): boolean;
}

function fileStats(size: number): StatsLike & { size: number } {
  return {
    isDirectory: () => false,
    isFile: () => true,
    size,
  };
}

function makeAdapter(overrides: Partial<S3Adapter> = {}): S3Adapter {
  return {
    headObject: vi.fn(async () => undefined),
    putObject: vi.fn(async () => undefined),
    ...overrides,
  } as unknown as S3Adapter;
}

function makeLogger(): Logger {
  return {
    warn: vi.fn(),
  } as unknown as Logger;
}
