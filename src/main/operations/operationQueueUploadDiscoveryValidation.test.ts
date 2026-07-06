/* oxlint-disable vitest/require-mock-type-parameters */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import type { Logger } from "../logging/logger.js";
import { OperationQueue } from "./operationQueue.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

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

describe("OperationQueue upload discovery validation", () => {
  beforeEach(() => {
    fsMock.lstat.mockReset();
    fsMock.mkdir.mockReset();
    fsMock.open.mockReset();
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
