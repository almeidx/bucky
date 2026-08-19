import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { OperationId, OperationReport } from "../../shared/types.js";
import { runUploadTransfer } from "./operationQueueUploadRunner.js";
import {
  createUploadOperationProgressState,
  queueUpload,
  updateUploadOperationProgress,
  type UploadOperationProgressHost,
} from "./operationQueueUploadProgressState.js";
import {
  connectionId,
  drainReadable,
  makeAdapter,
  makeHost,
  makeItem,
  makeRequest,
  makeTransfer,
} from "./operationQueueUploadRunnerTestHarness.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

describe("operationQueueUploadRunner", () => {
  it("uploads a file stream and tracks byte progress", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-runner-"));
    const path = join(root, "file.txt");
    try {
      await writeFile(path, "hello");
      const putObject = vi.fn<S3Adapter["putObject"]>(async (input) => {
        await drainReadable(input.body);
      }) as S3Adapter["putObject"];
      const host = makeHost({ adapter: makeAdapter({ putObject }) });
      const transfer = makeTransfer("uploads/file.txt");
      const onProgress = vi.fn<() => void>();

      await runUploadTransfer(host, {
        transfer,
        request: makeRequest("overwrite"),
        item: makeItem(path, "uploads/file.txt", 5),
        operationSignal: new AbortController().signal,
        onProgress,
      });

      expect(putObject).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "bucket",
          key: "uploads/file.txt",
          size: 5,
          abortSignal: expect.any(AbortSignal),
        }),
      );
      expect(transfer).toEqual(
        expect.objectContaining({
          status: "succeeded",
          bytesDone: 5,
          bytesTotal: 5,
          attempts: 1,
          message: "Upload complete.",
        }),
      );
      expect(onProgress).toHaveBeenCalled();
      expect(host.deleteAbortController).toHaveBeenCalledWith(transfer.id);
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("skips an existing remote object without reading the local file", async () => {
    const putObject = vi.fn<S3Adapter["putObject"]>(
      async () => undefined,
    ) as S3Adapter["putObject"];
    const host = makeHost({
      adapter: makeAdapter({
        headObject: vi.fn<S3Adapter["headObject"]>(async () => ({
          bucket: "bucket",
          key: "uploads/existing.txt",
          escapedKey: "uploads/existing.txt",
          s3Uri: "s3://bucket/uploads/existing.txt",
          metadata: {},
        })) as S3Adapter["headObject"],
        putObject,
      }),
    });
    const transfer = makeTransfer("uploads/existing.txt");

    await runUploadTransfer(host, {
      transfer,
      request: makeRequest("skip"),
      item: makeItem("/missing/local/file.txt", "uploads/existing.txt", 7),
      operationSignal: new AbortController().signal,
    });

    expect(host.adapter.headObject).toHaveBeenCalledWith(
      connectionId,
      "bucket",
      "uploads/existing.txt",
      false,
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(putObject).not.toHaveBeenCalled();
    expect(transfer).toEqual(
      expect.objectContaining({
        status: "skipped",
        message: "Skipped existing remote object.",
        bytesDone: 0,
        bytesTotal: 7,
      }),
    );
    expect(host.deleteAbortController).toHaveBeenCalledWith(transfer.id);
  });

  it("records provider upload failures on the transfer", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-runner-fail-"));
    const path = join(root, "blocked.txt");
    try {
      await writeFile(path, "blocked");
      const host = makeHost({
        adapter: makeAdapter({
          putObject: vi.fn<S3Adapter["putObject"]>(async () => {
            throw new Error("provider denied");
          }) as S3Adapter["putObject"],
        }),
      });
      const transfer = makeTransfer("blocked.txt");

      await runUploadTransfer(host, {
        transfer,
        request: makeRequest("overwrite"),
        item: makeItem(path, "blocked.txt", 7),
        operationSignal: new AbortController().signal,
      });

      expect(transfer).toEqual(
        expect.objectContaining({
          status: "failed",
          message: "provider denied",
        }),
      );
      expect(transfer.error).toEqual(expect.objectContaining({ message: "provider denied" }));
      expect(host.deleteAbortController).toHaveBeenCalledWith(transfer.id);
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it.each([
    {
      name: "updates upload summaries from queued counts and byte progress",
      bytes: { done: 3, total: 5 },
      queued: 2,
      succeeded: 1,
      summary: "Upload running: 2 queued, 1 complete, 3 B / 5 B uploaded.",
    },
    {
      name: "formats unknown byte totals",
      bytes: { done: 4 },
      queued: 1,
      succeeded: 0,
      summary: "Upload running: 1 queued, 0 complete, 4 B uploaded.",
    },
  ])("$name", ({ bytes, queued, succeeded, summary }) => {
    const report = makeUploadReport({ succeeded });
    const progress = createUploadOperationProgressState();
    const host = makeProgressHost(bytes);

    for (let index = 0; index < queued; index += 1) {
      queueUpload(progress);
    }
    updateUploadOperationProgress(host, report, progress);

    expect(host.updateReportSummary).toHaveBeenCalledWith(report, summary);
  });
});

function makeProgressHost(bytes: { done: number; total?: number }): UploadOperationProgressHost {
  return {
    transferByteProgress: vi.fn<UploadOperationProgressHost["transferByteProgress"]>(() => bytes),
    updateReportSummary: vi.fn<UploadOperationProgressHost["updateReportSummary"]>(
      (report, summary) => {
        report.summary = summary;
      },
    ),
  };
}

function makeUploadReport(overrides: Partial<OperationReport> = {}): OperationReport {
  return {
    id: "op_upload" as OperationId,
    kind: "upload",
    status: "running",
    createdAt: "2026-07-02T00:00:00.000Z",
    updatedAt: "2026-07-02T00:00:00.000Z",
    summary: "Upload running.",
    itemCount: 0,
    succeeded: 0,
    failed: 0,
    canceled: 0,
    details: [],
    ...overrides,
  };
}
