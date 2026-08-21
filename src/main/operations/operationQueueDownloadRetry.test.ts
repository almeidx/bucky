/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { connectionConcurrency } from "../../shared/modelDefaults.js";
import type { TransferId } from "../../shared/types.js";
import { OperationQueue } from "./operationQueue.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import {
  connectionId,
  failingReadable,
  hangingReadable,
  makeAdapter,
  makeLogger,
  waitForCondition,
  waitForReport,
} from "./operationQueueDownloadTestHarness.js";

type SendMock = ReturnType<typeof vi.fn>;

const helloEtag = '"5d41402abc4b2a76b9719d911017c592"';

let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "bucky-download-retry-"));
});

afterEach(async () => {
  await rm(root, { force: true, recursive: true });
});

function makeQueue(send: SendMock): OperationQueue {
  const adapter = makeAdapter({
    bundle: vi.fn(async () => ({
      client: { send },
      connection: {},
      secret: {},
    })) as unknown as S3Adapter["bundle"],
  });
  return new OperationQueue(adapter, makeLogger());
}

function retrySend(input: {
  failedHead: Record<string, unknown>;
  retriedBody: string;
  retriedHead: Record<string, unknown>;
}): SendMock {
  return vi
    .fn()
    .mockResolvedValueOnce(input.failedHead)
    .mockResolvedValueOnce({ Body: failingReadable() })
    .mockResolvedValueOnce(input.retriedHead)
    .mockResolvedValueOnce({ Body: Readable.from([input.retriedBody]) });
}

async function startDownload(queue: OperationQueue, conflictPolicy: "overwrite" | "rename") {
  return queue.startDownload({
    connectionId,
    bucket: "bucket",
    keys: ["file.txt"],
    prefixes: [],
    destination: root,
    conflictPolicy,
  });
}

describe("operationQueue download retry", () => {
  it.each([
    {
      expectedFile: "hello",
      expectedIfMatch: helloEtag,
      expectedRange: "bytes=3-",
      expectedTransfer: { status: "succeeded", attempts: 2, message: "Download complete." },
      failedHead: { ContentLength: 5, ETag: helloEtag },
      name: "resumes from the partial byte count with a Range request",
      partial: "hel",
      retriedBody: "lo",
      retriedHead: { ContentLength: 5, ETag: helloEtag },
    },
    {
      expectedFile: "world",
      expectedIfMatch: undefined,
      expectedRange: undefined,
      expectedTransfer: {
        status: "succeeded",
        attempts: 2,
        bytesDone: 5,
        message: "Download complete.",
      },
      failedHead: { ContentLength: 5, ETag: '"7d793037a0760186574b0282f2f435e7"' },
      name: "restarts when the partial already covers the known length",
      partial: "hello",
      retriedBody: "world",
      retriedHead: { ContentLength: 5, ETag: '"7d793037a0760186574b0282f2f435e7"' },
    },
    {
      expectedFile: "world",
      expectedIfMatch: undefined,
      expectedRange: undefined,
      expectedTransfer: {
        status: "succeeded",
        attempts: 2,
        bytesDone: 5,
        message: "Download complete.",
      },
      failedHead: { ContentLength: 5, ETag: '"old-version"' },
      name: "restarts when the remote object identity changes",
      partial: "hel",
      retriedBody: "world",
      retriedHead: { ContentLength: 5, ETag: '"new-version"' },
    },
    {
      expectedFile: "planet",
      expectedIfMatch: undefined,
      expectedRange: undefined,
      expectedTransfer: {
        status: "succeeded",
        attempts: 2,
        bytesDone: 6,
        message: "Download complete.",
      },
      failedHead: { ContentLength: 5, ETag: '"stable-etag"' },
      name: "restarts when the guarded content length changes",
      partial: "hel",
      retriedBody: "planet",
      retriedHead: { ContentLength: 6, ETag: '"stable-etag"' },
    },
    {
      expectedFile: "hello",
      expectedIfMatch: undefined,
      expectedRange: undefined,
      expectedTransfer: {
        status: "succeeded",
        attempts: 2,
        bytesDone: 5,
        message: "Download complete.",
      },
      failedHead: { ContentLength: 5 },
      name: "restarts when the remote ETag is unavailable",
      partial: "hel",
      retriedBody: "hello",
      retriedHead: { ContentLength: 5 },
    },
  ])("$name", async (row) => {
    const send = retrySend(row);
    const queue = makeQueue(send);

    const failedReport = await startDownload(queue, "overwrite");
    await waitForReport(queue, failedReport.id);
    const transfer = queue.transfers[0]!;
    expect(transfer.status).toBe("failed");
    await writeFile(join(root, "file.txt.part"), row.partial);

    const retryReport = await queue.retryTransfer(transfer.id);
    await waitForReport(queue, retryReport.id);

    expect(await readFile(join(root, "file.txt"), "utf8")).toBe(row.expectedFile);
    expect(send.mock.calls[3]?.[0]?.input.Range).toBe(row.expectedRange);
    expect(send.mock.calls[3]?.[0]?.input.IfMatch).toBe(row.expectedIfMatch);
    await expect(stat(join(root, "file.txt.part"))).rejects.toThrow("ENOENT");
    expect(queue.transfers[0]).toEqual(expect.objectContaining(row.expectedTransfer));
  });

  it("restarts fresh downloads when a stale part file exists without retry identity", async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
      .mockResolvedValueOnce({ Body: Readable.from(["hello"]) });
    const queue = makeQueue(send);
    await writeFile(join(root, "file.txt.part"), "stale");

    const report = await startDownload(queue, "overwrite");
    await waitForReport(queue, report.id);

    expect(await readFile(join(root, "file.txt"), "utf8")).toBe("hello");
    expect(send.mock.calls[1]?.[0]?.input.Range).toBeUndefined();
    expect(send.mock.calls[1]?.[0]?.input.IfMatch).toBeUndefined();
    await expect(stat(join(root, "file.txt.part"))).rejects.toThrow("ENOENT");
    expect(queue.transfers[0]).toEqual(
      expect.objectContaining({
        status: "succeeded",
        attempts: 1,
        bytesDone: 5,
        message: "Download complete.",
      }),
    );
  });

  it("retries canceled transfers after the local conflict is cleared", async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
      .mockResolvedValueOnce({ ContentLength: 5, ETag: helloEtag })
      .mockResolvedValueOnce({ Body: Readable.from(["hello"]) });
    const queue = makeQueue(send);
    await writeFile(join(root, "file.txt"), "local");

    const canceledReport = await queue.startDownload({
      connectionId,
      bucket: "bucket",
      keys: ["file.txt"],
      prefixes: [],
      destination: root,
      conflictPolicy: "cancel",
    });
    await waitForReport(queue, canceledReport.id);
    const transfer = queue.transfers[0]!;

    expect(transfer.status).toBe("canceled");
    await rm(join(root, "file.txt"));

    const retryReport = await queue.retryTransfer(transfer.id);
    await waitForReport(queue, retryReport.id);

    expect(await readFile(join(root, "file.txt"), "utf8")).toBe("hello");
    expect(queue.transfers[0]).toEqual(
      expect.objectContaining({
        status: "succeeded",
        attempts: 2,
        message: "Download complete.",
      }),
    );
  });

  it.each([
    {
      expectedDestination: "file (1).txt",
      expectedFiles: [["file (1).txt", "hello"]],
      expectedMissing: ["file.txt"],
      expectedRange: "bytes=3-",
      name: "retries renamed local conflicts against the originally resolved target",
      retriedBody: "lo",
      async prepareRetry(): Promise<void> {
        await writeFile(join(root, "file (1).txt.part"), "hel");
        await rm(join(root, "file.txt"));
      },
    },
    {
      expectedDestination: "file (2).txt",
      expectedFiles: [
        ["file.txt", "local"],
        ["file (1).txt", "occupied"],
        ["file (2).txt", "hello"],
      ],
      expectedMissing: [],
      expectedRange: undefined,
      name: "retries renamed local conflicts with a new target when the previous target is occupied",
      retriedBody: "hello",
      async prepareRetry(): Promise<void> {
        await writeFile(join(root, "file (1).txt"), "occupied");
      },
    },
  ])("$name", async (row) => {
    const send = retrySend({
      failedHead: { ContentLength: 5, ETag: helloEtag },
      retriedBody: row.retriedBody,
      retriedHead: { ContentLength: 5, ETag: helloEtag },
    });
    const queue = makeQueue(send);
    await writeFile(join(root, "file.txt"), "local");

    const failedReport = await startDownload(queue, "rename");
    await waitForReport(queue, failedReport.id);
    const transfer = queue.transfers[0]!;

    expect(transfer).toEqual(
      expect.objectContaining({
        status: "failed",
        destination: join(root, "file (1).txt"),
      }),
    );
    await expect(stat(join(root, "file (1).txt.part"))).resolves.toBeDefined();
    await row.prepareRetry();

    const retryReport = await queue.retryTransfer(transfer.id);
    await waitForReport(queue, retryReport.id);

    for (const [name, content] of row.expectedFiles) {
      expect(await readFile(join(root, name!), "utf8")).toBe(content);
    }
    for (const name of row.expectedMissing) {
      await expect(readFile(join(root, name), "utf8")).rejects.toThrow("ENOENT");
    }
    expect(send.mock.calls[3]?.[0]?.input.Range).toBe(row.expectedRange);
    expect(queue.transfers[0]).toEqual(
      expect.objectContaining({
        status: "succeeded",
        destination: join(root, row.expectedDestination),
        attempts: 2,
      }),
    );
  });

  it("cancels queued retries before issuing another provider GET", async () => {
    const gate = Promise.withResolvers<void>();
    let retryGetCalls = 0;
    let activeBlockingGets = 0;
    const send = vi.fn(
      async (command: { constructor: { name: string }; input?: { Key?: string } }) => {
        if (command.constructor.name === "HeadObjectCommand") {
          return { ContentLength: 5, ETag: helloEtag };
        }
        if (command.input?.Key === "retry.txt") {
          retryGetCalls += 1;
          return { Body: failingReadable() };
        }
        if (command.input?.Key?.startsWith("block-")) {
          activeBlockingGets += 1;
          await gate.promise;
          return { Body: Readable.from(["hello"]) };
        }
        return { Body: Readable.from(["hello"]) };
      },
    );
    const queue = makeQueue(send);
    const blockingKeys = Array.from(
      { length: connectionConcurrency() },
      (_item, index) => `block-${index}.txt`,
    );
    try {
      const failedReport = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["retry.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, failedReport.id);
      const failedTransfer = queue.transfers.find((item) => item.key === "retry.txt")!;
      expect(failedTransfer.status).toBe("failed");
      expect(failedTransfer.startedAt).toBeDefined();
      expect(failedTransfer.bytesDone).toBeGreaterThan(0);
      expect(failedTransfer.bytesTotal).toBe(5);
      expect(retryGetCalls).toBe(1);

      const blockingReport = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: blockingKeys,
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForCondition(() => activeBlockingGets === connectionConcurrency());

      const retryReport = await queue.retryTransfer(failedTransfer.id);
      expect(failedTransfer).toEqual(
        expect.objectContaining({
          status: "queued",
          message: "Retry queued.",
          error: undefined,
          startedAt: undefined,
          completedAt: undefined,
          bytesDone: 0,
          bytesTotal: undefined,
        }),
      );
      queue.cancelOperation(retryReport.id);

      gate.resolve();
      await waitForReport(queue, retryReport.id);
      await waitForReport(queue, blockingReport.id);

      expect(retryGetCalls).toBe(1);
      expect(failedTransfer.status).toBe("canceled");
      expect(queue.reports.find((report) => report.id === retryReport.id)).toEqual(
        expect.objectContaining({
          status: "canceled",
          canceled: 1,
          details: [
            expect.objectContaining({
              key: "retry.txt",
              status: "canceled",
              message: "Canceled before download started.",
            }),
          ],
        }),
      );
    } finally {
      gate.resolve();
    }
  });

  it("rejects retry requests for missing or still-running transfers", async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
      .mockResolvedValueOnce({ Body: hangingReadable() });
    const queue = makeQueue(send);

    await expect(queue.retryTransfer("missing" as TransferId)).rejects.toThrow(
      "Transfer cannot be retried.",
    );

    const report = await startDownload(queue, "overwrite");
    await waitForCondition(() => queue.transfers[0]?.status === "running");

    await expect(queue.retryTransfer(queue.transfers[0]!.id)).rejects.toThrow(
      "Only failed or canceled transfers can be retried.",
    );

    queue.cancelOperation(report.id);
    await waitForReport(queue, report.id);
  });
});
