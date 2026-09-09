import { getEventListeners } from "node:events";
import { createReadStream, type ReadStream } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import type { OperationId, OperationReport } from "../../shared/types.js";
import { runUploadTransfer } from "./operationQueueUploadRunner.js";
import {
  createUploadOperationProgressState,
  queueUpload,
  updateUploadOperationProgress,
  type UploadOperationProgressHost,
} from "./operationQueueUploadOperation.js";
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
import { waitForCondition } from "./operationQueueTestUtils.js";

vi.mock("node:fs", async (importOriginal) => {
  const original = await importOriginal<typeof import("node:fs")>();
  return {
    ...original,
    createReadStream: vi.fn<typeof createReadStream>(original.createReadStream),
  };
});

describe("operationQueueUploadRunner", () => {
  it.each([0, 5, 2 * 1024 * 1024])(
    "uploads a %i-byte file stream and tracks progress",
    async (size) => {
      const root = await mkdtemp(join(tmpdir(), "bucky-upload-runner-"));
      const path = join(root, "file.txt");
      try {
        await writeFile(path, Buffer.alloc(size));
        const putObject = vi.fn<S3Adapter["putObject"]>(async (input) => {
          await drainReadable(input.body);
        }) as S3Adapter["putObject"];
        const host = makeHost({ adapter: makeAdapter({ putObject }) });
        const transfer = makeTransfer("uploads/file.txt");
        const onProgress = vi.fn<() => void>();

        await runUploadTransfer(host, {
          transfer,
          request: makeRequest("overwrite"),
          item: makeItem(path, "uploads/file.txt", size),
          operationSignal: new AbortController().signal,
          onProgress,
        });

        expect(putObject).toHaveBeenCalledWith(
          expect.objectContaining({
            connectionId,
            bucket: "bucket",
            key: "uploads/file.txt",
            size,
            abortSignal: expect.any(AbortSignal),
          }),
        );
        expect(transfer).toEqual(
          expect.objectContaining({
            status: "succeeded",
            bytesDone: size,
            bytesTotal: size,
            attempts: 1,
            message: "Upload complete.",
          }),
        );
        expect(onProgress.mock.calls.length > 0).toBe(size > 0);
        expect(vi.mocked(putObject).mock.calls[0]![0].body.destroyed).toBe(true);
        expect(host.deleteAbortController).toHaveBeenCalledWith(transfer.id);
      } finally {
        await rm(root, { force: true, recursive: true });
      }
    },
  );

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

describe("upload stream lifecycle", () => {
  it.each([
    { bytes: 0, cancel: undefined },
    { bytes: 3, cancel: undefined },
    { bytes: 3, cancel: "operation" },
    { bytes: 3, cancel: "transfer" },
  ])(
    "preserves a source failure after $bytes bytes with $cancel cancellation during provider cleanup",
    async ({ bytes, cancel }) => {
      const combinedSignals = vi.spyOn(AbortSignal, "any");
      const source = new Readable({ read() {} });
      vi.mocked(createReadStream).mockReturnValueOnce(source as ReadStream);
      const sourceError = Object.assign(new Error("local read failed"), { code: "EIO" });
      const started = Promise.withResolvers<Parameters<S3Adapter["putObject"]>[0]>();
      const provider = Promise.withResolvers<void>();
      const host = makeHost({
        adapter: makeAdapter({
          putObject: vi.fn<S3Adapter["putObject"]>(async (input) => {
            started.resolve(input);
            await provider.promise;
          }),
        }),
      });
      const transfer = makeTransfer("file.txt");
      const operation = new AbortController();
      const running = runUploadTransfer(host, {
        transfer,
        request: makeRequest("overwrite"),
        item: makeItem("/controlled/file.txt", "file.txt", 10),
        operationSignal: operation.signal,
      });
      const input = await started.promise;
      const sourceErrorObservers = getEventListeners(source, "error").filter((listener) =>
        getEventListeners(input.body, "error").includes(listener),
      );
      try {
        if (bytes) {
          source.push(Buffer.alloc(bytes));
          await waitForCondition(() => transfer.bytesDone === bytes);
        }
        source.destroy(sourceError);
        await waitForCondition(() => input.abortSignal!.aborted, { timeoutMs: 500 });
        expect(host.deleteAbortController).not.toHaveBeenCalled();
        expect(transfer.status).toBe("running");
        if (cancel) {
          const controller = vi.mocked(host.setAbortController).mock.calls[0]![1];
          (cancel === "operation" ? operation : controller).abort();
        }
        provider.reject(Object.assign(new Error("request aborted"), { name: "AbortError" }));
        await running;

        expect(transfer).toEqual(
          expect.objectContaining({
            status: "failed",
            bytesDone: bytes,
            completedAt: expect.any(String),
            error: expect.objectContaining({ category: "unknown", message: "local read failed" }),
          }),
        );
        expect(source.destroyed).toBe(true);
        expect(input.body.destroyed).toBe(true);
        expect(sourceErrorObservers).not.toHaveLength(0);
        for (const listener of sourceErrorObservers) {
          expect(getEventListeners(source, "error")).not.toContain(listener);
          expect(getEventListeners(input.body, "error")).not.toContain(listener);
        }
        expect(getEventListeners(operation.signal, "abort")).toHaveLength(0);
        expect(getEventListeners(input.abortSignal!, "abort")).toHaveLength(0);
        for (const result of combinedSignals.mock.results) {
          expect(getEventListeners(result.value, "abort")).toHaveLength(0);
        }
        expect(host.deleteAbortController).toHaveBeenCalledExactlyOnceWith(transfer.id);
      } finally {
        provider.reject(new Error("test cleanup"));
        source.destroy();
        input.body.destroy();
        await running;
        combinedSignals.mockRestore();
      }
    },
  );

  it("preserves the source error when provider rejection overtakes pipeline cleanup", async () => {
    const source = new Readable({ read() {} });
    vi.mocked(createReadStream).mockReturnValueOnce(source as ReadStream);
    const started = Promise.withResolvers<Parameters<S3Adapter["putObject"]>[0]>();
    const provider = Promise.withResolvers<void>();
    const cleanupStarted = Promise.withResolvers<void>();
    const cleanup = Promise.withResolvers<void>();
    const sourceError = new Error("initiating source failure");
    const host = makeHost({
      adapter: makeAdapter({
        putObject: vi.fn<S3Adapter["putObject"]>(async (input) => {
          vi.spyOn(input.body, "_destroy").mockImplementation((error, callback) => {
            cleanupStarted.resolve();
            void cleanup.promise.then(() => callback(error));
          });
          started.resolve(input);
          await provider.promise;
        }),
      }),
    });
    const transfer = makeTransfer("file.txt");
    const operation = new AbortController();
    const running = runUploadTransfer(host, {
      transfer,
      request: makeRequest("overwrite"),
      item: makeItem("/controlled/file.txt", "file.txt", 10),
      operationSignal: operation.signal,
    });
    const input = await started.promise;
    try {
      source.destroy(sourceError);
      await cleanupStarted.promise;
      provider.reject(new Error("later provider failure"));
      await waitForCondition(() => input.abortSignal!.aborted, { timeoutMs: 500 });
      operation.abort();
      cleanup.resolve();
      await running;

      expect(transfer).toEqual(
        expect.objectContaining({
          status: "failed",
          error: expect.objectContaining({
            category: "unknown",
            message: "initiating source failure",
          }),
        }),
      );
      expect(source.destroyed).toBe(true);
      expect(input.body.destroyed).toBe(true);
      expect(host.deleteAbortController).toHaveBeenCalledExactlyOnceWith(transfer.id);
    } finally {
      provider.resolve();
      cleanup.resolve();
      source.destroy();
      input.body.destroy();
      await running;
    }
  });

  it("closes local streams when the provider rejects without consuming the body", async () => {
    const source = new Readable({ read() {} });
    vi.mocked(createReadStream).mockReturnValueOnce(source as ReadStream);
    const putObject = vi.fn<S3Adapter["putObject"]>(async () => {
      throw Object.assign(new Error("provider unavailable"), {
        $metadata: { httpStatusCode: 503, requestId: "upload-request" },
      });
    });
    const host = makeHost({ adapter: makeAdapter({ putObject }) });
    const transfer = makeTransfer("file.txt");
    try {
      await runUploadTransfer(host, {
        transfer,
        request: makeRequest("overwrite"),
        item: makeItem("/controlled/file.txt", "file.txt", 10),
        operationSignal: new AbortController().signal,
      });

      expect(source.destroyed).toBe(true);
      expect(putObject.mock.calls[0]![0].body.destroyed).toBe(true);
      expect(transfer).toEqual(
        expect.objectContaining({
          status: "failed",
          bytesDone: 0,
          error: expect.objectContaining({
            category: "throttling",
            httpStatus: 503,
            providerRequestId: "upload-request",
          }),
        }),
      );
      expect(host.deleteAbortController).toHaveBeenCalledExactlyOnceWith(transfer.id);
    } finally {
      source.destroy();
      putObject.mock.calls[0]?.[0].body.destroy();
    }
  });

  it.each([
    { cancel: "operation", name: "Error" },
    { cancel: "transfer", name: "Error" },
    { cancel: undefined, name: "AbortError" },
  ])(
    "preserves a provider $name with $cancel cancellation during stream cleanup",
    async ({ cancel, name }) => {
      const cleanupStarted = Promise.withResolvers<void>();
      const cleanup = Promise.withResolvers<void>();
      const cleanupError = new Error("stream cleanup failed");
      const source = new Readable({
        read() {},
        destroy(_error, callback) {
          cleanupStarted.resolve();
          void cleanup.promise.then(() => callback(cleanupError));
        },
      });
      vi.mocked(createReadStream).mockReturnValueOnce(source as ReadStream);
      const providerError = Object.assign(new Error("provider unavailable"), {
        name,
        $metadata: { httpStatusCode: 503, requestId: "original-upload-request" },
      });
      const putObject = vi.fn<S3Adapter["putObject"]>(async () => {
        throw providerError;
      });
      const host = makeHost({ adapter: makeAdapter({ putObject }) });
      const transfer = makeTransfer("file.txt");
      const operation = new AbortController();
      const running = runUploadTransfer(host, {
        transfer,
        request: makeRequest("overwrite"),
        item: makeItem("/controlled/file.txt", "file.txt", 10),
        operationSignal: operation.signal,
      });
      try {
        await cleanupStarted.promise;
        expect(host.deleteAbortController).not.toHaveBeenCalled();
        expect(transfer.status).toBe("running");
        if (cancel) {
          const controller = vi.mocked(host.setAbortController).mock.calls[0]![1];
          (cancel === "operation" ? operation : controller).abort();
        }
        cleanup.resolve();
        await running;

        expect(transfer).toEqual(
          expect.objectContaining({
            status: "failed",
            error: expect.objectContaining({
              category: "throttling",
              message: "The provider is slowing requests down.",
              httpStatus: 503,
              providerRequestId: "original-upload-request",
              redactedDetail: expect.stringContaining("provider unavailable"),
            }),
          }),
        );
        expect(source.destroyed).toBe(true);
        expect(putObject.mock.calls[0]![0].body.destroyed).toBe(true);
        expect(host.deleteAbortController).toHaveBeenCalledExactlyOnceWith(transfer.id);
      } finally {
        cleanup.resolve();
        source.destroy();
        await running;
      }
    },
  );

  it.each([
    { target: "operation", providerFails: false },
    { target: "transfer", providerFails: false },
    { target: "operation", providerFails: true },
    { target: "transfer", providerFails: true },
  ])(
    "keeps $target cancellation first when the provider later fails=$providerFails",
    async ({ target, providerFails }) => {
      const source = new Readable({ read() {} });
      vi.mocked(createReadStream).mockReturnValueOnce(source as ReadStream);
      const started = Promise.withResolvers<Parameters<S3Adapter["putObject"]>[0]>();
      const provider = Promise.withResolvers<void>();
      const host = makeHost({
        adapter: makeAdapter({
          putObject: vi.fn<S3Adapter["putObject"]>(async (input) => {
            started.resolve(input);
            await provider.promise;
          }),
        }),
      });
      const transfer = makeTransfer("file.txt");
      const operation = new AbortController();
      const running = runUploadTransfer(host, {
        transfer,
        request: makeRequest("overwrite"),
        item: makeItem("/controlled/file.txt", "file.txt", 10),
        operationSignal: operation.signal,
      });
      const input = await started.promise;
      const controller = vi.mocked(host.setAbortController).mock.calls[0]![1];
      try {
        source.push(Buffer.from("abc"));
        await waitForCondition(() => transfer.bytesDone === 3);
        (target === "operation" ? operation : controller).abort();
        await waitForCondition(() => input.abortSignal!.aborted, { timeoutMs: 500 });
        if (providerFails) {
          provider.reject(new Error("provider failed after cancellation"));
        } else {
          // A provider that acknowledges cancellation by resolving cannot mark this successful.
          provider.resolve();
        }
        await running;

        expect(transfer).toEqual(
          expect.objectContaining({
            status: "canceled",
            bytesDone: 3,
            completedAt: expect.any(String),
          }),
        );
        expect(transfer.error).toBeUndefined();
        expect(source.destroyed).toBe(true);
        expect(input.body.destroyed).toBe(true);
        expect(getEventListeners(operation.signal, "abort")).toHaveLength(0);
        expect(getEventListeners(controller.signal, "abort")).toHaveLength(0);
        expect(getEventListeners(input.abortSignal!, "abort")).toHaveLength(0);
        expect(host.deleteAbortController).toHaveBeenCalledExactlyOnceWith(transfer.id);
      } finally {
        provider.resolve();
        source.destroy();
        input.body.destroy();
        await running;
      }
    },
  );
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
