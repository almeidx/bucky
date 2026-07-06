/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { OperationQueue } from "./operationQueue.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import {
  connectionId,
  failingReadable,
  makeAdapter,
  makeLogger,
  waitForReport,
} from "./operationQueueDownloadTestHarness.js";

type HeadResult = {
  ContentLength: number;
  ETag?: string;
};

type RestartRetryCase = {
  expectedBytesDone: number;
  expectedFile: string;
  failedHead: HeadResult;
  partial: string;
  retriedBody: string;
  retriedHead: HeadResult;
  tempPrefix: string;
};

describe("operationQueue download restart retry operation", () => {
  it("restarts failed download retries when the partial already covers the known length", async () => {
    await expectRestartRetry({
      expectedBytesDone: 5,
      expectedFile: "world",
      failedHead: {
        ContentLength: 5,
        ETag: '"7d793037a0760186574b0282f2f435e7"',
      },
      partial: "hello",
      retriedBody: "world",
      retriedHead: {
        ContentLength: 5,
        ETag: '"7d793037a0760186574b0282f2f435e7"',
      },
      tempPrefix: "bucky-retry-full-part-",
    });
  });

  it("restarts failed download retries when the remote object identity changes", async () => {
    await expectRestartRetry({
      expectedBytesDone: 5,
      expectedFile: "world",
      failedHead: {
        ContentLength: 5,
        ETag: '"old-version"',
      },
      partial: "hel",
      retriedBody: "world",
      retriedHead: {
        ContentLength: 5,
        ETag: '"new-version"',
      },
      tempPrefix: "bucky-retry-changed-object-",
    });
  });

  it("restarts failed download retries when the guarded content length changes", async () => {
    await expectRestartRetry({
      expectedBytesDone: 6,
      expectedFile: "planet",
      failedHead: {
        ContentLength: 5,
        ETag: '"stable-etag"',
      },
      partial: "hel",
      retriedBody: "planet",
      retriedHead: {
        ContentLength: 6,
        ETag: '"stable-etag"',
      },
      tempPrefix: "bucky-retry-changed-length-",
    });
  });

  it("restarts failed download retries when the remote ETag is unavailable", async () => {
    await expectRestartRetry({
      expectedBytesDone: 5,
      expectedFile: "hello",
      failedHead: {
        ContentLength: 5,
      },
      partial: "hel",
      retriedBody: "hello",
      retriedHead: {
        ContentLength: 5,
      },
      tempPrefix: "bucky-retry-missing-etag-",
    });
  });
});

async function expectRestartRetry(input: RestartRetryCase): Promise<void> {
  const root = await mkdtemp(join(tmpdir(), input.tempPrefix));
  const send = vi
    .fn()
    .mockResolvedValueOnce(input.failedHead)
    .mockResolvedValueOnce({
      Body: failingReadable(),
    })
    .mockResolvedValueOnce(input.retriedHead)
    .mockResolvedValueOnce({
      Body: Readable.from([input.retriedBody]),
    });
  const adapter = makeAdapter({
    bundle: vi.fn(async () => ({
      client: { send },
      connection: {},
      secret: {},
    })) as unknown as S3Adapter["bundle"],
  });
  const queue = new OperationQueue(adapter, makeLogger());
  try {
    const failedReport = await queue.startDownload({
      connectionId,
      bucket: "bucket",
      keys: ["file.txt"],
      prefixes: [],
      destination: root,
      conflictPolicy: "overwrite",
    });
    await waitForReport(queue, failedReport.id);
    const transfer = queue.transfers[0]!;

    expect(transfer.status).toBe("failed");
    await writeFile(join(root, "file.txt.part"), input.partial);

    const retryReport = await queue.retryTransfer(transfer.id);
    await waitForReport(queue, retryReport.id);

    expect(await readFile(join(root, "file.txt"), "utf8")).toBe(input.expectedFile);
    expect(send.mock.calls[3]?.[0]?.input.Range).toBeUndefined();
    expect(send.mock.calls[3]?.[0]?.input.IfMatch).toBeUndefined();
    await expect(stat(join(root, "file.txt.part"))).rejects.toThrow("ENOENT");
    expect(queue.transfers[0]).toEqual(
      expect.objectContaining({
        status: "succeeded",
        attempts: 2,
        bytesDone: input.expectedBytesDone,
        message: "Download complete.",
      }),
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}
