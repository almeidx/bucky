/* oxlint-disable vitest/require-mock-type-parameters */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OperationQueue } from "./operationQueue.js";
import type { Logger } from "../logging/logger.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import type { ConnectionId, OperationId } from "../../shared/types.js";

const fsMock = vi.hoisted(() => ({
  lstat: vi.fn(),
  mkdir: vi.fn(),
  open: vi.fn(),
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
    fsMock.readdir.mockReset();
    fsMock.rename.mockReset();
    fsMock.rm.mockReset();
    fsMock.stat.mockReset();
  });

  it("stops walking directory entries after discovery is canceled between file stats", async () => {
    const rootPath = "/uploads/site";
    const rootStat = deferred<StatsLike>();
    let queue: OperationQueue | undefined;
    let reportId: OperationId | undefined;
    fsMock.lstat.mockImplementation(async (path: string) => {
      if (path === rootPath) {
        return rootStat.promise;
      }
      if (path === "/uploads/site/a.txt") {
        if (queue && reportId) {
          queue.cancelOperation(reportId);
        }
        return fileStats(1);
      }
      throw new Error(`Unexpected lstat path: ${path}`);
    });
    fsMock.readdir.mockResolvedValueOnce([fileDirent("a.txt"), fileDirent("b.txt")]);
    const adapter = makeAdapter({
      putObject: vi.fn(async () => {
        throw new Error("upload should not start after discovery cancellation");
      }),
    });
    queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startUpload({
      connectionId,
      bucket: "bucket",
      prefix: "uploads/",
      paths: [rootPath],
      conflictPolicy: "overwrite",
    });
    reportId = report.id;
    rootStat.resolve(directoryStats());
    await waitForReport(queue, report.id);

    expect(fsMock.lstat).toHaveBeenCalledWith(rootPath);
    expect(fsMock.lstat).toHaveBeenCalledWith("/uploads/site/a.txt");
    expect(fsMock.lstat).not.toHaveBeenCalledWith("/uploads/site/b.txt");
    expect(adapter.putObject).not.toHaveBeenCalled();
    expect(queue.transfers).toHaveLength(0);
    expect(queue.reports.find((item) => item.id === report.id)).toEqual(
      expect.objectContaining({
        status: "canceled",
        succeeded: 0,
        failed: 0,
        canceled: 0,
        summary: "upload canceled: 0 succeeded, 0 failed, 0 canceled, 0 skipped.",
      }),
    );
  });
});

interface StatsLike {
  isDirectory(): boolean;
  isFile(): boolean;
}

interface DirentLike extends StatsLike {
  name: string;
}

function directoryStats(): StatsLike {
  return {
    isDirectory: () => true,
    isFile: () => false,
  };
}

function fileStats(size: number): StatsLike & { size: number } {
  return {
    isDirectory: () => false,
    isFile: () => true,
    size,
  };
}

function fileDirent(name: string): DirentLike {
  return {
    name,
    isDirectory: () => false,
    isFile: () => true,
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

async function waitForReport(queue: OperationQueue, id: string, timeoutMs = 5_000): Promise<void> {
  const started = performance.now();
  while (performance.now() - started < timeoutMs) {
    const report = queue.reports.find((item) => item.id === id);
    if (report && ["succeeded", "failed", "canceled"].includes(report.status)) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error(`Timed out waiting for operation report ${id}`);
}

function deferred<T>(): { promise: Promise<T>; resolve(value: T): void } {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((innerResolve) => {
    resolve = innerResolve;
  });
  return { promise, resolve };
}
