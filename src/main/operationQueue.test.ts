/* oxlint-disable vitest/require-mock-type-parameters */
import { lstat, mkdir, mkdtemp, readFile, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { OperationQueue } from "./operationQueue.js";
import type { Logger } from "./logger.js";
import type { S3Adapter } from "./s3Adapter.js";
import type {
  ConnectionId,
  OperationId,
  OperationReport,
  RenamePlan,
  TransferId,
} from "../shared/types.js";
import { connectionConcurrency } from "../shared/model.js";

const connectionId = "conn" as ConnectionId;

describe("OperationQueue", () => {
  it("normalizes download requests before recursive listing", async () => {
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(async function* () {}),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startDownload({
      connectionId: " conn ",
      bucket: " bucket ",
      keys: [],
      prefixes: [" prefix/ "],
      destination: " /tmp/download-root ",
      destinationKind: "directory",
      conflictPolicy: "overwrite",
    });

    await waitForReport(queue, report.id);

    expect(adapter.listObjectsRecursive).toHaveBeenCalledWith(
      "conn",
      "bucket",
      " prefix/ ",
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
  });

  it("rejects malformed download requests before reports or provider calls", async () => {
    const adapter = makeAdapter();
    const queue = new OperationQueue(adapter, makeLogger());

    await expect(queue.startDownload(undefined)).rejects.toThrow(
      "Download input must be an object",
    );
    await expect(
      queue.startDownload({
        connectionId: 123,
        bucket: "bucket",
        keys: [],
        prefixes: [],
        destination: "/tmp/download-root",
        conflictPolicy: "overwrite",
      }),
    ).rejects.toThrow("Connection id must be a string");
    await expect(
      queue.startDownload({
        connectionId,
        bucket: 123,
        keys: [],
        prefixes: [],
        destination: "/tmp/download-root",
        conflictPolicy: "overwrite",
      }),
    ).rejects.toThrow("Bucket must be a string");
    await expect(
      queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: "file.txt",
        prefixes: [],
        destination: "/tmp/download-root",
        conflictPolicy: "overwrite",
      }),
    ).rejects.toThrow("Download keys must be an array");
    await expect(
      queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: [123],
        prefixes: [],
        destination: "/tmp/download-root",
        conflictPolicy: "overwrite",
      }),
    ).rejects.toThrow("Download keys must contain only strings");
    await expect(
      queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: [""],
        prefixes: [],
        destination: "/tmp/download-root",
        conflictPolicy: "overwrite",
      }),
    ).rejects.toThrow("Download keys must not contain empty object keys");
    await expect(
      queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: [],
        prefixes: "prefix/",
        destination: "/tmp/download-root",
        conflictPolicy: "overwrite",
      }),
    ).rejects.toThrow("Download prefixes must be an array");
    await expect(
      queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: [],
        prefixes: [123],
        destination: "/tmp/download-root",
        conflictPolicy: "overwrite",
      }),
    ).rejects.toThrow("Download prefixes must contain only strings");
    await expect(
      queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: [],
        prefixes: [""],
        destination: "/tmp/download-root",
        conflictPolicy: "overwrite",
      }),
    ).rejects.toThrow("Download prefixes must not contain empty prefixes");
    await expect(
      queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: [],
        prefixes: [],
        destination: 123,
        conflictPolicy: "overwrite",
      }),
    ).rejects.toThrow("Download destination must be a string");
    await expect(
      queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: [],
        prefixes: [],
        destination: "/tmp/download-root",
        destinationKind: "archive",
        conflictPolicy: "overwrite",
      }),
    ).rejects.toThrow("Download destination kind is invalid");
    await expect(
      queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: [],
        prefixes: [],
        destination: "/tmp/download-root",
        conflictPolicy: "replace",
      }),
    ).rejects.toThrow("Download conflict policy is invalid");
    await expect(
      queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: [],
        prefixes: [],
        destination: "/tmp/download-root",
        conflictPolicy: "overwrite",
      }),
    ).rejects.toThrow("Download request must include at least one key or prefix");

    expect(queue.reports).toHaveLength(0);
    expect(adapter.listObjectsRecursive).not.toHaveBeenCalled();
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
  });

  it("uploads selected files and directory trees under the requested prefix", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-queue-"));
    const filePath = join(root, "README.md");
    const directoryPath = join(root, "site");
    try {
      await mkdir(join(directoryPath, "assets"), { recursive: true });
      await writeFile(filePath, "hello");
      await writeFile(join(directoryPath, "index.html"), "<h1>Home</h1>");
      await writeFile(join(directoryPath, "assets", "app.css"), "body{}");
      const putObject = vi.fn(async (input: { body: Readable; key: string; size?: number }) => {
        await drainReadable(input.body);
      });
      const adapter = makeAdapter({ putObject });
      const queue = new OperationQueue(adapter, makeLogger());

      const report = await queue.startUpload({
        connectionId: " conn ",
        bucket: " bucket ",
        prefix: "docs",
        paths: [filePath, directoryPath],
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(adapter.headObject).not.toHaveBeenCalled();
      expect(putObject.mock.calls.map((call) => call[0].key).sort()).toEqual([
        "docs/README.md",
        "docs/site/assets/app.css",
        "docs/site/index.html",
      ]);
      expect(
        putObject.mock.calls.map((call) => call[0].size).sort((a, b) => (a ?? 0) - (b ?? 0)),
      ).toEqual([5, 6, 13]);
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          kind: "upload",
          status: "succeeded",
          itemCount: 3,
          succeeded: 3,
        }),
      );
      expect(queue.transfers).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            kind: "upload",
            key: "docs/README.md",
            bytesDone: 5,
            bytesTotal: 5,
            status: "succeeded",
          }),
        ]),
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("ignores non-file entries inside uploaded directories", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-directory-specials-"));
    const directoryPath = join(root, "site");
    try {
      await mkdir(directoryPath);
      await writeFile(join(directoryPath, "index.html"), "<h1>Home</h1>");
      await symlink(join(directoryPath, "index.html"), join(directoryPath, "linked.html"));
      const putObject = vi.fn(async (input: { body: Readable; key: string }) => {
        await drainReadable(input.body);
      });
      const adapter = makeAdapter({ putObject });
      const queue = new OperationQueue(adapter, makeLogger());

      const report = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "docs/",
        paths: [directoryPath],
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, report.id);

      expect(putObject.mock.calls.map((call) => call[0].key)).toEqual(["docs/site/index.html"]);
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "succeeded",
          itemCount: 1,
          succeeded: 1,
        }),
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("skips upload objects that already exist when remote conflict policy is skip", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-skip-"));
    const filePath = join(root, "exists.txt");
    try {
      await writeFile(filePath, "present");
      const adapter = makeAdapter({
        headObject: vi.fn(async () => ({
          bucket: "bucket",
          key: "uploads/exists.txt",
          escapedKey: "uploads/exists.txt",
          s3Uri: "s3://bucket/uploads/exists.txt",
          metadata: {},
        })),
        putObject: vi.fn(async () => undefined),
      });
      const queue = new OperationQueue(adapter, makeLogger());

      const report = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths: [filePath],
        conflictPolicy: "skip",
      });

      await waitForReport(queue, report.id);

      expect(adapter.headObject).toHaveBeenCalledWith(
        connectionId,
        "bucket",
        "uploads/exists.txt",
        false,
        expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
      );
      expect(adapter.putObject).not.toHaveBeenCalled();
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          kind: "upload",
          status: "skipped",
          itemCount: 1,
          succeeded: 0,
        }),
      );
      expect(queue.reports.find((item) => item.id === report.id)?.details[0]).toEqual(
        expect.objectContaining({
          key: "uploads/exists.txt",
          status: "skipped",
          message: "Skipped existing remote object.",
        }),
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("uploads when remote skip policy finds no existing object", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-skip-missing-"));
    const filePath = join(root, "fresh.txt");
    try {
      await writeFile(filePath, "fresh");
      const putObject = vi.fn(async (input: { body: Readable }) => {
        await drainReadable(input.body);
      });
      const adapter = makeAdapter({ putObject });
      const queue = new OperationQueue(adapter, makeLogger());

      const report = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        paths: [filePath],
        conflictPolicy: "skip",
      });
      await waitForReport(queue, report.id);

      expect(adapter.headObject).toHaveBeenCalledWith(
        connectionId,
        "bucket",
        "fresh.txt",
        false,
        expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
      );
      expect(putObject).toHaveBeenCalledWith(
        expect.objectContaining({
          key: "fresh.txt",
          size: 5,
        }),
      );
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "succeeded",
          succeeded: 1,
          failed: 0,
        }),
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("cancels upload items when remote conflict policy is cancel", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-cancel-conflict-"));
    const filePath = join(root, "exists.txt");
    try {
      await writeFile(filePath, "present");
      const adapter = makeAdapter({
        headObject: vi.fn(async () => ({
          bucket: "bucket",
          key: "uploads/exists.txt",
          escapedKey: "uploads/exists.txt",
          s3Uri: "s3://bucket/uploads/exists.txt",
          metadata: {},
        })),
        putObject: vi.fn(async () => undefined),
      });
      const queue = new OperationQueue(adapter, makeLogger());

      const report = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths: [filePath],
        conflictPolicy: "cancel",
      });
      await waitForReport(queue, report.id);

      expect(adapter.putObject).not.toHaveBeenCalled();
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "canceled",
          canceled: 1,
        }),
      );
      expect(queue.reports.find((item) => item.id === report.id)?.details[0]).toEqual(
        expect.objectContaining({
          key: "uploads/exists.txt",
          status: "canceled",
          message: "Canceled because the remote object already exists.",
        }),
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("fails upload conflict probes that return non-missing provider errors", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-conflict-probe-failure-"));
    const filePath = join(root, "blocked.txt");
    try {
      await writeFile(filePath, "blocked");
      const adapter = makeAdapter({
        headObject: vi.fn(async () => {
          throw {
            name: "AccessDenied",
            message: "Access denied",
            $metadata: { httpStatusCode: 403, requestId: "REQ-UPLOAD-HEAD" },
          };
        }),
        putObject: vi.fn(async () => undefined),
      });
      const queue = new OperationQueue(adapter, makeLogger());

      const report = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths: [filePath],
        conflictPolicy: "skip",
      });
      await waitForReport(queue, report.id);

      expect(adapter.putObject).not.toHaveBeenCalled();
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "failed",
          failed: 1,
          retryable: true,
        }),
      );
      expect(queue.reports.find((item) => item.id === report.id)?.details[0]).toEqual(
        expect.objectContaining({
          key: "uploads/blocked.txt",
          status: "failed",
          error: expect.objectContaining({ category: "access-denied" }),
        }),
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("finishes empty upload directories without provider writes", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-empty-dir-"));
    const directoryPath = join(root, "empty");
    try {
      await mkdir(directoryPath);
      const adapter = makeAdapter();
      const queue = new OperationQueue(adapter, makeLogger());

      const report = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths: [directoryPath],
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, report.id);

      expect(adapter.putObject).not.toHaveBeenCalled();
      expect(queue.transfers).toHaveLength(0);
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "succeeded",
          itemCount: 0,
          succeeded: 0,
          summary: "upload finished: 0 succeeded, 0 failed, 0 canceled, 0 skipped.",
        }),
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("fails non-regular upload paths before provider writes", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-special-path-"));
    const filePath = join(root, "source.txt");
    const symlinkPath = join(root, "linked.txt");
    try {
      await writeFile(filePath, "linked");
      await symlink(filePath, symlinkPath);
      const adapter = makeAdapter();
      const queue = new OperationQueue(adapter, makeLogger());

      const report = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths: [symlinkPath],
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, report.id);

      expect(adapter.putObject).not.toHaveBeenCalled();
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "failed",
          failed: 1,
          summary: "Upload paths must be regular files or directories.",
        }),
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("retries failed upload transfers", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-transfer-retry-"));
    const filePath = join(root, "retry.txt");
    try {
      await writeFile(filePath, "retry");
      let attempts = 0;
      const putObject = vi.fn(async (input: { body: Readable }) => {
        attempts += 1;
        await drainReadable(input.body);
        if (attempts === 1) {
          throw new Error("temporary upload failure");
        }
      });
      const adapter = makeAdapter({ putObject });
      const queue = new OperationQueue(adapter, makeLogger());

      const failedReport = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths: [filePath],
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, failedReport.id);
      const transfer = queue.transfers[0]!;
      expect(transfer.status).toBe("failed");

      const retryReport = await queue.retryTransfer(transfer.id);
      await waitForReport(queue, retryReport.id);

      expect(retryReport.kind).toBe("upload");
      expect(putObject).toHaveBeenCalledTimes(2);
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          attempts: 2,
          bytesDone: 5,
          bytesTotal: 5,
          message: "Upload complete.",
        }),
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("cancels queued upload transfer retries before provider writes", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-transfer-retry-cancel-"));
    const filePath = join(root, "retry.txt");
    const blockerPaths = Array.from({ length: connectionConcurrency() }, (_item, index) =>
      join(root, `blocker-${index}.txt`),
    );
    const releaseBlockers = deferred();
    const runningBlockers = new Set<string>();
    try {
      await writeFile(filePath, "retry");
      await Promise.all(blockerPaths.map((path, index) => writeFile(path, `blocker-${index}`)));
      let retryAttempts = 0;
      const putObject = vi.fn(async (input: { body: Readable; key: string }) => {
        if (input.key === "uploads/retry.txt") {
          retryAttempts += 1;
          await drainReadable(input.body);
          if (retryAttempts === 1) {
            throw new Error("temporary upload failure");
          }
          throw new Error("retry upload should not start after queued cancellation");
        }
        runningBlockers.add(input.key);
        await releaseBlockers.promise;
        await drainReadable(input.body);
      });
      const adapter = makeAdapter({ putObject });
      const queue = new OperationQueue(adapter, makeLogger());

      const failedReport = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths: [filePath],
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, failedReport.id);
      const transfer = queue.transfers[0]!;
      expect(transfer.status).toBe("failed");

      const blockingReport = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths: blockerPaths,
        conflictPolicy: "overwrite",
      });
      await waitForCondition(() => runningBlockers.size === connectionConcurrency());

      const retryReport = await queue.retryTransfer(transfer.id);
      await waitForCondition(() => transfer.status === "queued");
      queue.cancelTransfer(transfer.id);
      const canceledSnapshot = {
        status: transfer.status,
        message: transfer.message,
        completedAt: transfer.completedAt,
      };

      releaseBlockers.resolve();
      await waitForReport(queue, retryReport.id);
      await waitForReport(queue, blockingReport.id);

      expect(canceledSnapshot).toEqual(
        expect.objectContaining({
          status: "canceled",
          message: "Canceled before upload started.",
          completedAt: expect.any(String),
        }),
      );
      expect({
        status: transfer.status,
        message: transfer.message,
        completedAt: transfer.completedAt,
      }).toEqual(canceledSnapshot);
      expect(
        putObject.mock.calls.filter((call) => call[0].key === "uploads/retry.txt"),
      ).toHaveLength(1);
      expect(queue.reports.find((item) => item.id === retryReport.id)).toEqual(
        expect.objectContaining({
          status: "canceled",
          canceled: 1,
          failed: 0,
          details: [
            expect.objectContaining({
              key: "uploads/retry.txt",
              status: "canceled",
              message: "Canceled before upload started.",
            }),
          ],
        }),
      );
    } finally {
      releaseBlockers.resolve();
      await rm(root, { force: true, recursive: true });
    }
  });

  it("retries only failed upload report items", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-operation-retry-"));
    const okPath = join(root, "ok.txt");
    const retryPath = join(root, "retry.txt");
    try {
      await writeFile(okPath, "ok");
      await writeFile(retryPath, "retry");
      let retryAttempts = 0;
      const putObject = vi.fn(async (input: { body: Readable; key: string }) => {
        await drainReadable(input.body);
        if (input.key === "uploads/retry.txt") {
          retryAttempts += 1;
          if (retryAttempts === 1) {
            throw new Error("temporary upload failure");
          }
        }
      });
      const adapter = makeAdapter({ putObject });
      const queue = new OperationQueue(adapter, makeLogger());

      const failedReport = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths: [okPath, retryPath],
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, failedReport.id);
      expect(queue.reports.find((item) => item.id === failedReport.id)).toEqual(
        expect.objectContaining({
          status: "failed",
          succeeded: 1,
          failed: 1,
          retryable: true,
        }),
      );

      const retryReport = await queue.retryOperation(failedReport.id);
      await waitForReport(queue, retryReport.id);

      expect(putObject.mock.calls.map((call) => call[0].key)).toEqual([
        "uploads/ok.txt",
        "uploads/retry.txt",
        "uploads/retry.txt",
      ]);
      expect(queue.reports.find((item) => item.id === retryReport.id)).toEqual(
        expect.objectContaining({
          kind: "upload",
          status: "succeeded",
          succeeded: 1,
          failed: 0,
        }),
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("cancels running uploads when an operation is canceled", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-cancel-running-"));
    const filePath = join(root, "slow.txt");
    const started = deferred();
    const release = deferred();
    try {
      await writeFile(filePath, "slow");
      const adapter = makeAdapter({
        putObject: vi.fn(async () => {
          started.resolve();
          await release.promise;
        }),
      });
      const queue = new OperationQueue(adapter, makeLogger());

      const report = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths: [filePath],
        conflictPolicy: "overwrite",
      });
      await started.promise;
      queue.cancelOperation(report.id);
      release.resolve();
      await waitForReport(queue, report.id);

      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "canceled",
          canceled: 1,
        }),
      );
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "canceled",
          message: "Canceled.",
        }),
      );
    } finally {
      release.resolve();
      await rm(root, { force: true, recursive: true });
    }
  });

  it("cancels queued uploads before they start", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-cancel-queued-"));
    const release = deferred();
    const paths = Array.from({ length: connectionConcurrency() + 1 }, (_item, index) =>
      join(root, `file-${index}.txt`),
    );
    const activeKeys = new Set<string>();
    try {
      await Promise.all(paths.map((path, index) => writeFile(path, `file-${index}`)));
      const putObject = vi.fn(async (input: { body: Readable; key: string }) => {
        activeKeys.add(input.key);
        await release.promise;
        await drainReadable(input.body);
      });
      const adapter = makeAdapter({ putObject });
      const queue = new OperationQueue(adapter, makeLogger());

      const report = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths,
        conflictPolicy: "overwrite",
      });

      await waitForCondition(
        () =>
          activeKeys.size === connectionConcurrency() &&
          queue.transfers.some((item) => item.status === "queued"),
      );
      const queued = queue.transfers.find((item) => item.status === "queued")!;
      queue.cancelTransfer(queued.id);
      const canceledSnapshot = {
        status: queued.status,
        message: queued.message,
        completedAt: queued.completedAt,
      };
      expect(canceledSnapshot).toEqual(
        expect.objectContaining({
          status: "canceled",
          message: "Canceled before upload started.",
          completedAt: expect.any(String),
        }),
      );

      release.resolve();
      await waitForReport(queue, report.id);

      expect({
        status: queued.status,
        message: queued.message,
        completedAt: queued.completedAt,
      }).toEqual(canceledSnapshot);
      expect(putObject.mock.calls.some((call) => call[0].key === queued.key)).toBe(false);
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "canceled",
          succeeded: connectionConcurrency(),
          canceled: 1,
        }),
      );
      expect(queue.reports.find((item) => item.id === report.id)?.details).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            key: queued.key,
            status: "canceled",
            message: "Canceled before upload started.",
          }),
        ]),
      );
    } finally {
      release.resolve();
      await rm(root, { force: true, recursive: true });
    }
  });

  it("cancels directory uploads during discovery before transfer rows are queued", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-cancel-discovery-"));
    const directoryPath = join(root, "site");
    try {
      await mkdir(directoryPath);
      await writeFile(join(directoryPath, "index.html"), "<h1>Home</h1>");
      const adapter = makeAdapter({
        putObject: vi.fn(async () => {
          throw new Error("upload should not start after discovery cancellation");
        }),
      });
      const queue = new OperationQueue(adapter, makeLogger());

      const report = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths: [directoryPath],
        conflictPolicy: "overwrite",
      });
      queue.cancelOperation(report.id);
      await waitForReport(queue, report.id);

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
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("cancels uploads from the running notification before discovering local paths", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-cancel-before-discovery-"));
    const filePath = join(root, "queued.txt");
    try {
      await writeFile(filePath, "queued");
      const adapter = makeAdapter({
        putObject: vi.fn(async () => {
          throw new Error("upload should not start after immediate cancellation");
        }),
      });
      const queue = new OperationQueue(adapter, makeLogger());
      let canceled = false;
      queue.onChange(() => {
        const report = queue.reports.find((item) => item.summary.startsWith("Upload running:"));
        if (!canceled && report?.status === "running") {
          canceled = true;
          queue.cancelOperation(report.id);
        }
      });

      const report = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths: [filePath],
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, report.id);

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
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("stops queueing discovered upload files after operation cancellation", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-cancel-during-queue-"));
    const directoryPath = join(root, "site");
    try {
      await mkdir(directoryPath);
      await writeFile(join(directoryPath, "a.txt"), "a");
      await writeFile(join(directoryPath, "b.txt"), "b");
      await writeFile(join(directoryPath, "c.txt"), "c");
      const adapter = makeAdapter({
        putObject: vi.fn(async () => {
          throw new Error("upload should not start after queue-time cancellation");
        }),
      });
      const queue = new OperationQueue(adapter, makeLogger());
      let canceled = false;
      queue.onChange(() => {
        const report = queue.reports.find((item) => item.kind === "upload");
        if (!canceled && report?.status === "running" && queue.transfers.length > 0) {
          canceled = true;
          queue.cancelOperation(report.id);
        }
      });

      const report = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths: [directoryPath],
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, report.id);

      expect(adapter.putObject).not.toHaveBeenCalled();
      expect(queue.transfers).toHaveLength(1);
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          key: "uploads/site/a.txt",
          status: "canceled",
          message: "Canceled before upload started.",
        }),
      );
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "canceled",
          succeeded: 0,
          failed: 0,
          canceled: 1,
          summary: "upload canceled: 0 succeeded, 0 failed, 1 canceled, 0 skipped.",
        }),
      );
      expect(queue.reports.find((item) => item.id === report.id)?.details).toEqual([
        expect.objectContaining({
          key: "uploads/site/a.txt",
          status: "canceled",
          message: "Canceled before upload started.",
        }),
      ]);
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("stops walking sibling upload directory entries after operation cancellation", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-cancel-nested-walk-"));
    const directoryPath = join(root, "site");
    try {
      await mkdir(join(directoryPath, "a"), { recursive: true });
      await writeFile(join(directoryPath, "a", "one.txt"), "one");
      await writeFile(join(directoryPath, "z.txt"), "z");
      const adapter = makeAdapter({
        putObject: vi.fn(async () => {
          throw new Error("upload should not start after nested walk cancellation");
        }),
      });
      const queue = new OperationQueue(adapter, makeLogger());
      let canceled = false;
      queue.onChange(() => {
        const report = queue.reports.find((item) => item.kind === "upload");
        if (!canceled && report?.status === "running" && queue.transfers.length > 0) {
          canceled = true;
          queue.cancelOperation(report.id);
        }
      });

      const report = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths: [directoryPath],
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, report.id);

      expect(adapter.putObject).not.toHaveBeenCalled();
      expect(queue.transfers).toHaveLength(1);
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          key: "uploads/site/a/one.txt",
          status: "canceled",
          message: "Canceled before upload started.",
        }),
      );
      expect(queue.transfers.some((item) => item.key === "uploads/site/z.txt")).toBe(false);
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "canceled",
          succeeded: 0,
          failed: 0,
          canceled: 1,
          summary: "upload canceled: 0 succeeded, 0 failed, 1 canceled, 0 skipped.",
        }),
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("cancels upload discovery failures when the operation was already aborted", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-cancel-missing-discovery-"));
    const missingPath = join(root, "missing.txt");
    try {
      const adapter = makeAdapter({
        putObject: vi.fn(async () => {
          throw new Error("upload should not start after discovery cancellation");
        }),
      });
      const queue = new OperationQueue(adapter, makeLogger());

      const report = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths: [missingPath],
        conflictPolicy: "overwrite",
      });
      queue.cancelOperation(report.id);
      await waitForReport(queue, report.id);

      expect(adapter.putObject).not.toHaveBeenCalled();
      expect(queue.transfers).toHaveLength(0);
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "canceled",
          failed: 0,
          canceled: 0,
          summary: "upload canceled: 0 succeeded, 0 failed, 0 canceled, 0 skipped.",
        }),
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("rejects upload operation retries when failed details no longer match attempted items", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-stale-operation-retry-"));
    const filePath = join(root, "retry.txt");
    try {
      await writeFile(filePath, "retry");
      const adapter = makeAdapter({
        putObject: vi.fn(async (input: { body: Readable }) => {
          await drainReadable(input.body);
          throw new Error("temporary upload failure");
        }),
      });
      const queue = new OperationQueue(adapter, makeLogger());

      const failedReport = await queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "uploads/",
        paths: [filePath],
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, failedReport.id);
      const failed = queue.reports.find((item) => item.id === failedReport.id)!;
      expect(failed).toEqual(
        expect.objectContaining({
          status: "failed",
          retryable: true,
        }),
      );

      failed.details = [
        {
          key: "uploads/missing.txt",
          status: "failed",
          message: "Old failed detail from a stale report.",
        },
      ];

      await expect(queue.retryOperation(failedReport.id)).rejects.toThrow(
        "Upload report has no failed file uploads to retry.",
      );
      expect(adapter.putObject).toHaveBeenCalledTimes(1);
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("rejects malformed upload requests before reports or provider calls", async () => {
    const adapter = makeAdapter();
    const queue = new OperationQueue(adapter, makeLogger());

    await expect(queue.startUpload(undefined)).rejects.toThrow("Upload input must be an object");
    await expect(
      queue.startUpload({
        connectionId: 123,
        bucket: "bucket",
        prefix: "",
        paths: ["/tmp/file.txt"],
        conflictPolicy: "overwrite",
      }),
    ).rejects.toThrow("Connection id must be a string");
    await expect(
      queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: 123,
        paths: ["/tmp/file.txt"],
        conflictPolicy: "overwrite",
      }),
    ).rejects.toThrow("Upload prefix must be a string");
    await expect(
      queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "",
        paths: "/tmp/file.txt",
        conflictPolicy: "overwrite",
      }),
    ).rejects.toThrow("Upload paths must be an array");
    await expect(
      queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "",
        paths: [123],
        conflictPolicy: "overwrite",
      }),
    ).rejects.toThrow("Upload paths must contain only strings");
    await expect(
      queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "",
        paths: [""],
        conflictPolicy: "overwrite",
      }),
    ).rejects.toThrow("Upload paths must not contain empty paths");
    await expect(
      queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "",
        paths: [],
        conflictPolicy: "overwrite",
      }),
    ).rejects.toThrow("Upload request must include at least one local path");
    await expect(
      queue.startUpload({
        connectionId,
        bucket: "bucket",
        prefix: "",
        paths: ["/tmp/file.txt"],
        conflictPolicy: "rename",
      }),
    ).rejects.toThrow("Remote conflict policy is invalid");

    expect(queue.reports).toHaveLength(0);
    expect(adapter.headObject).not.toHaveBeenCalled();
    expect(adapter.putObject).not.toHaveBeenCalled();
  });

  it("normalizes delete requests before listing or deleting", async () => {
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(async function* (
        _connectionId: ConnectionId,
        _bucket: string,
        _prefix: string,
        _options: { abortSignal?: AbortSignal },
      ) {
        yield { key: " prefix/a.txt " };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startDelete({
      connectionId: " conn ",
      bucket: " bucket ",
      keys: [" root.txt "],
      prefixes: [" prefix/ "],
    });

    await waitForReport(queue, report.id);

    expect(adapter.listObjectsRecursive).toHaveBeenCalledWith(
      "conn",
      "bucket",
      " prefix/ ",
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(adapter.deleteObjects).toHaveBeenCalledWith(
      "conn",
      "bucket",
      [" root.txt ", " prefix/a.txt "],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
  });

  it("rejects malformed delete requests before reports or provider calls", async () => {
    const adapter = makeAdapter();
    const queue = new OperationQueue(adapter, makeLogger());

    await expect(queue.startDelete(undefined)).rejects.toThrow("Delete input must be an object");
    await expect(
      queue.startDelete({
        connectionId,
        bucket: 123,
        keys: [],
        prefixes: [],
      }),
    ).rejects.toThrow("Bucket must be a string");
    await expect(
      queue.startDelete({
        connectionId,
        bucket: "bucket",
        keys: "root.txt",
        prefixes: [],
      }),
    ).rejects.toThrow("Delete keys must be an array");
    await expect(
      queue.startDelete({
        connectionId,
        bucket: "bucket",
        keys: [123],
        prefixes: [],
      }),
    ).rejects.toThrow("Delete keys must contain only strings");
    await expect(
      queue.startDelete({
        connectionId,
        bucket: "bucket",
        keys: [""],
        prefixes: [],
      }),
    ).rejects.toThrow("Delete keys must not contain empty object keys");
    await expect(
      queue.startDelete({
        connectionId,
        bucket: "bucket",
        keys: [],
        prefixes: "prefix/",
      }),
    ).rejects.toThrow("Delete prefixes must be an array");
    await expect(
      queue.startDelete({
        connectionId,
        bucket: "bucket",
        keys: [],
        prefixes: [123],
      }),
    ).rejects.toThrow("Delete prefixes must contain only strings");
    await expect(
      queue.startDelete({
        connectionId,
        bucket: "bucket",
        keys: [],
        prefixes: [""],
      }),
    ).rejects.toThrow("Delete prefixes must not contain empty prefixes");
    await expect(
      queue.startDelete({
        connectionId: " ",
        bucket: "bucket",
        keys: [],
        prefixes: [],
      }),
    ).rejects.toThrow("Connection id must not be empty");
    await expect(
      queue.startDelete({
        connectionId,
        bucket: "bucket",
        keys: [],
        prefixes: [],
      }),
    ).rejects.toThrow("Delete request must include at least one key or prefix");

    expect(queue.reports).toHaveLength(0);
    expect(adapter.listObjectsRecursive).not.toHaveBeenCalled();
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
  });

  it("expands prefixes lazily and deletes in batches", async () => {
    const listObjectsRecursive = vi.fn(async function* (
      _connectionId: ConnectionId,
      _bucket: string,
      _prefix: string,
      _options: { abortSignal?: AbortSignal },
    ) {
      yield { key: "prefix/a.txt" };
      yield { key: "prefix/b.txt" };
    });
    const adapter = makeAdapter({
      listObjectsRecursive,
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startDelete({
      connectionId,
      bucket: "bucket",
      keys: ["root.txt"],
      prefixes: ["prefix/"],
    });

    await waitForReport(queue, report.id);

    expect(listObjectsRecursive).toHaveBeenCalledWith(
      connectionId,
      "bucket",
      "prefix/",
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(adapter.deleteObjects).toHaveBeenCalledWith(
      connectionId,
      "bucket",
      ["root.txt", "prefix/a.txt", "prefix/b.txt"],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(queue.reports[0]?.succeeded).toBe(3);
  });

  it("updates recursive delete reports while listing and deleting", async () => {
    const deleteGate = deferred();
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(async function* () {
        yield { key: "prefix/a.txt" };
        yield { key: "prefix/b.txt" };
      }),
      deleteObjects: vi.fn(async (_connectionId, _bucket, keys: string[]) => {
        await deleteGate.promise;
        return keys.map((key) => ({
          key,
          status: "succeeded" as const,
          message: "Deleted current version.",
        }));
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    const summaries: string[] = [];
    queue.onChange(() => {
      const summary = queue.reports[0]?.summary;
      if (summary) {
        summaries.push(summary);
      }
    });

    const report = await queue.startDelete({
      connectionId,
      bucket: "bucket",
      keys: ["root.txt"],
      prefixes: ["prefix/"],
    });

    await waitForCondition(() =>
      summaries.some((summary) => summary.includes("3 object(s) discovered")),
    );
    expect(summaries).toContain("Delete running: 3 object(s) discovered, 0 deleted.");

    deleteGate.resolve();
    await waitForReport(queue, report.id);

    expect(queue.reports[0]?.summary).toContain("3 succeeded");
  });

  it("unsubscribes change listeners from later queue updates", async () => {
    const adapter = makeAdapter();
    const queue = new OperationQueue(adapter, makeLogger());
    let calls = 0;
    const unsubscribe = queue.onChange(() => {
      calls += 1;
    });

    const first = await queue.startDelete({
      connectionId,
      bucket: "bucket",
      keys: ["one.txt"],
      prefixes: [],
    });
    await waitForReport(queue, first.id);

    expect(calls).toBeGreaterThan(0);
    unsubscribe();
    const callsAfterUnsubscribe = calls;

    const second = await queue.startDelete({
      connectionId,
      bucket: "bucket",
      keys: ["two.txt"],
      prefixes: [],
    });
    await waitForReport(queue, second.id);

    expect(calls).toBe(callsAfterUnsubscribe);
  });

  it("isolates failing change listeners from later listeners and queue completion", async () => {
    const adapter = makeAdapter();
    const logger = makeLogger();
    const queue = new OperationQueue(adapter, logger);
    const listenerError = new Error("listener failed");
    const laterListener = vi.fn();

    queue.onChange(() => {
      throw listenerError;
    });
    queue.onChange(laterListener);

    const report = await queue.startDelete({
      connectionId,
      bucket: "bucket",
      keys: ["one.txt"],
      prefixes: [],
    });
    await waitForReport(queue, report.id);

    expect(laterListener).toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "succeeded",
        succeeded: 1,
      }),
    );
    expect(logger.warn).toHaveBeenCalledWith("Operation queue listener failed", listenerError);
  });

  it("streams recursive delete batches before enumeration completes", async () => {
    const continueListing = deferred();
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(async function* () {
        for (let index = 0; index < 1000; index += 1) {
          yield { key: `prefix/item-${index}.txt` };
        }
        await continueListing.promise;
        yield { key: "prefix/item-1000.txt" };
      }),
      deleteObjects: vi.fn(async (_connectionId, _bucket, keys: string[]) =>
        keys.map((key) => ({
          key,
          status: "succeeded" as const,
          message: "Deleted current version.",
        })),
      ),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startDelete({
      connectionId,
      bucket: "bucket",
      keys: [],
      prefixes: ["prefix/"],
    });

    await waitForCondition(() => vi.mocked(adapter.deleteObjects).mock.calls.length === 1);
    expect(vi.mocked(adapter.deleteObjects).mock.calls[0]?.[2]).toHaveLength(1000);

    continueListing.resolve();
    await waitForReport(queue, report.id);

    expect(vi.mocked(adapter.deleteObjects).mock.calls[1]?.[2]).toEqual(["prefix/item-1000.txt"]);
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        succeeded: 1001,
        status: "succeeded",
      }),
    );
  });

  it("does not flush discovered recursive delete keys after cancellation", async () => {
    const firstKeyProcessed = deferred();
    const continueListing = deferred();
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(async function* () {
        yield { key: "prefix/a.txt" };
        firstKeyProcessed.resolve();
        await continueListing.promise;
        yield { key: "prefix/b.txt" };
      }),
      deleteObjects: vi.fn(async () => {
        throw new Error("delete should not start after cancellation");
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startDelete({
      connectionId,
      bucket: "bucket",
      keys: [],
      prefixes: ["prefix/"],
    });

    await firstKeyProcessed.promise;
    queue.cancelOperation(report.id);
    continueListing.resolve();
    await waitForReport(queue, report.id);

    expect(adapter.listObjectsRecursive).toHaveBeenCalledWith(
      connectionId,
      "bucket",
      "prefix/",
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "canceled",
        details: [],
      }),
    );
  });

  it("stops recursive delete before listing the next prefix after cancellation", async () => {
    let queue: OperationQueue;
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(async function* (_connectionId, _bucket, prefix) {
        if (prefix === "second/") {
          throw new Error("second prefix should not be listed after cancellation");
        }
        yield { key: "first/a.txt" };
        const report = queue.reports.find((item) => item.kind === "delete");
        queue.cancelOperation(report!.id);
      }),
      deleteObjects: vi.fn(async () => {
        throw new Error("delete should not start after cancellation");
      }),
    });
    queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startDelete({
      connectionId,
      bucket: "bucket",
      keys: [],
      prefixes: ["first/", "second/"],
    });
    await waitForReport(queue, report.id);

    expect(adapter.listObjectsRecursive).toHaveBeenCalledTimes(1);
    expect(adapter.listObjectsRecursive).toHaveBeenCalledWith(
      connectionId,
      "bucket",
      "first/",
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "canceled",
        succeeded: 0,
        failed: 0,
        details: [],
      }),
    );
  });

  it("reports recursive delete listing abort errors as canceled after operation cancellation", async () => {
    const continueListing = deferred();
    const warn = vi.fn(async () => undefined);
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(
        () =>
          ({
            [Symbol.asyncIterator]() {
              return this;
            },
            async next() {
              await continueListing.promise;
              throw new Error("provider observed delete abort");
            },
          }) as AsyncIterableIterator<{ key: string }>,
      ) as unknown as S3Adapter["listObjectsRecursive"],
      deleteObjects: vi.fn(async () => {
        throw new Error("delete should not start after listing abort");
      }),
    });
    const queue = new OperationQueue(adapter, { warn } as unknown as Logger);

    const report = await queue.startDelete({
      connectionId,
      bucket: "bucket",
      keys: [],
      prefixes: ["prefix/"],
    });

    await waitForCondition(() => queue.reports[0]?.status === "running");
    queue.cancelOperation(report.id);
    continueListing.resolve();
    await waitForReport(queue, report.id);

    expect(queue.reports.find((item) => item.id === report.id)).toEqual(
      expect.objectContaining({
        status: "canceled",
        failed: 0,
        canceled: 0,
        details: [],
        summary: "delete canceled: 0 succeeded, 0 failed, 0 canceled, 0 skipped.",
      }),
    );
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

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

  it("retries only failed delete report items", async () => {
    let deleteCalls = 0;
    const adapter = makeAdapter({
      deleteObjects: vi.fn(async (_connectionId, _bucket, keys: string[]) => {
        deleteCalls += 1;
        return keys.map((key) =>
          key === "blocked.txt" && deleteCalls === 1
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
        );
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startDelete({
      connectionId,
      bucket: "bucket",
      keys: ["ok.txt", "blocked.txt"],
      prefixes: [],
    });
    await waitForReport(queue, report.id);
    expect(queue.reports[0]).toEqual(expect.objectContaining({ retryable: true }));

    const retryReport = await queue.retryOperation(report.id);
    await waitForReport(queue, retryReport.id);

    expect(adapter.deleteObjects).toHaveBeenNthCalledWith(
      2,
      connectionId,
      "bucket",
      ["blocked.txt"],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        kind: "delete",
        status: "succeeded",
        succeeded: 1,
        failed: 0,
      }),
    );
    expect(queue.reports[0]).toEqual(expect.not.objectContaining({ retryable: true }));
  });

  it("rejects invalid delete operation retry requests before starting provider writes", async () => {
    const adapter = makeAdapter({
      deleteObjects: vi.fn(async (_connectionId, _bucket, keys: string[]) =>
        keys.map((key) =>
          key === "blocked.txt"
            ? {
                key,
                status: "failed" as const,
                message: "The provider denied delete.",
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

    await expect(queue.retryOperation("op_missing" as OperationId)).rejects.toThrow(
      "Operation report cannot be retried.",
    );

    const successReport = await queue.startDelete({
      connectionId,
      bucket: "bucket",
      keys: ["ok.txt"],
      prefixes: [],
    });
    await waitForReport(queue, successReport.id);
    await expect(queue.retryOperation(successReport.id)).rejects.toThrow(
      "Only failed operation reports can be retried.",
    );

    const failedReport = await queue.startDelete({
      connectionId,
      bucket: "bucket",
      keys: ["blocked.txt"],
      prefixes: [],
    });
    await waitForReport(queue, failedReport.id);
    const failed = queue.reports.find((item) => item.id === failedReport.id);
    expect(failed).toEqual(expect.objectContaining({ status: "failed", retryable: true }));
    const deleteCallCount = vi.mocked(adapter.deleteObjects).mock.calls.length;

    delete failed!.retryable;
    await expect(queue.retryOperation(failedReport.id)).rejects.toThrow(
      "Operation report is no longer retryable.",
    );
    expect(adapter.deleteObjects).toHaveBeenCalledTimes(deleteCallCount);
    failed!.retryable = true;

    failed!.details = failed!.details.map((detail) => ({
      ...detail,
      status: "succeeded" as const,
    }));
    failed!.failed = 0;
    failed!.succeeded = failed!.details.length;

    await expect(queue.retryOperation(failedReport.id)).rejects.toThrow(
      "Operation report has no failed items to retry.",
    );
    expect(adapter.deleteObjects).toHaveBeenCalledTimes(deleteCallCount);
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

  it("records per-key canceled outcomes when a delete batch rejects after cancellation", async () => {
    const deleteStarted = deferred();
    let rejectDelete: (error: unknown) => void = () => undefined;
    const adapter = makeAdapter({
      deleteObjects: vi.fn(async () => {
        deleteStarted.resolve();
        return await new Promise<never>((_resolve, reject) => {
          rejectDelete = reject;
        });
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startDelete({
      connectionId,
      bucket: "bucket",
      keys: ["a.txt", "b.txt"],
      prefixes: [],
    });

    await deleteStarted.promise;
    queue.cancelOperation(report.id);
    rejectDelete(new Error("provider observed delete abort"));
    await waitForReport(queue, report.id);

    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "canceled",
        succeeded: 0,
        failed: 0,
        canceled: 2,
      }),
    );
    expect(queue.reports[0]?.summary).toContain("2 canceled");
    expect(queue.reports[0]?.details).toEqual([
      expect.objectContaining({
        key: "a.txt",
        status: "canceled",
        message: "Canceled before delete batch finished.",
      }),
      expect.objectContaining({
        key: "b.txt",
        status: "canceled",
        message: "Canceled before delete batch finished.",
      }),
    ]);
  });

  it("updates recursive download reports while discovering prefix objects", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-progress-"));
    const continueListing = deferred();
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
      .mockResolvedValueOnce({ Body: hangingReadable() });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
      listObjectsRecursive: vi.fn(async function* () {
        yield { key: "prefix/a.txt" };
        await continueListing.promise;
        yield { key: "prefix/b.txt" };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    const summaries: string[] = [];
    queue.onChange(() => {
      const summary = queue.reports[0]?.summary;
      if (summary) {
        summaries.push(summary);
      }
    });
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: [],
        prefixes: ["prefix/"],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForCondition(() =>
        summaries.some((summary) => summary.includes("3 B / 5 B downloaded")),
      );
      expect(summaries).toContain(
        "Download running: 0 queued, 0 discovered from prefixes, 0 complete, 0 B downloaded. Prefix totals are still being discovered.",
      );
      expect(summaries).toContain(
        "Download running: 1 queued, 1 discovered from prefixes, 0 complete, 3 B / 5 B downloaded. Prefix totals are still being discovered.",
      );
      expect(summaries.some((summary) => summary.includes("0 B / 0 B"))).toBe(false);

      queue.cancelOperation(report.id);
      continueListing.resolve();
      await waitForReport(queue, report.id);
    } finally {
      continueListing.resolve();
      await rm(root, { recursive: true, force: true });
    }
  });

  it("does not show unknown prefix totals for direct object downloads", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-object-progress-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
      .mockResolvedValueOnce({ Body: hangingReadable() });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const registry = makePartialRegistry();
    const queue = new OperationQueue(adapter, makeLogger(), registry);
    const summaries: string[] = [];
    queue.onChange(() => {
      const summary = queue.reports[0]?.summary;
      if (summary) {
        summaries.push(summary);
      }
    });
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["object.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForCondition(() =>
        summaries.some((summary) => summary.includes("3 B / 5 B downloaded")),
      );
      expect(summaries).toContain("Download running: 0 queued, 0 complete, 0 B downloaded.");
      expect(summaries.at(-1)).toBe(
        "Download running: 1 queued, 0 complete, 3 B / 5 B downloaded.",
      );
      expect(summaries.some((summary) => summary.includes("Prefix totals"))).toBe(false);
      expect(summaries.some((summary) => summary.includes("0 B / 0 B"))).toBe(false);

      queue.cancelOperation(report.id);
      await waitForReport(queue, report.id);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("preserves selected prefix directories during recursive downloads", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-prefix-tree-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
      });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
      listObjectsRecursive: vi.fn(async function* () {
        yield { key: "configs/nested/hello.txt" };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: [],
        prefixes: ["configs/"],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "configs", "nested", "hello.txt"), "utf8")).toBe("hello");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          destination: join(root, "configs", "nested", "hello.txt"),
          status: "succeeded",
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("skips recursive download rows outside the requested prefix", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-prefix-skip-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
      });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
      listObjectsRecursive: vi.fn(async function* () {
        yield { key: "other/stray.txt" };
        yield { key: "configs/nested/hello.txt" };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: [],
        prefixes: ["configs/"],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(send).toHaveBeenCalledTimes(2);
      expect(await readFile(join(root, "configs", "nested", "hello.txt"), "utf8")).toBe("hello");
      await expect(readFile(join(root, "other", "stray.txt"), "utf8")).rejects.toThrow("ENOENT");
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "succeeded",
          succeeded: 1,
          failed: 0,
          canceled: 0,
          details: expect.arrayContaining([
            expect.objectContaining({
              key: "other/stray.txt",
              status: "skipped",
              message: "Skipped object outside requested prefix.",
            }),
            expect.objectContaining({
              key: "configs/nested/hello.txt",
              status: "succeeded",
            }),
          ]),
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("waits for queued recursive downloads before failing on listing errors", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-list-failure-"));
    const finishBody = deferred();
    let getStarted = false;
    let listingFailed = false;
    const warn = vi.fn(async () => undefined);
    const send = vi.fn(async (command: { constructor: { name: string } }) => {
      if (command.constructor.name !== "GetObjectCommand") {
        return {
          ContentLength: 5,
          ETag: '"5d41402abc4b2a76b9719d911017c592"',
        };
      }
      getStarted = true;
      return {
        Body: Readable.from(
          (async function* () {
            await finishBody.promise;
            yield "hello";
          })(),
        ),
      };
    });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
      listObjectsRecursive: vi.fn(async function* () {
        yield { key: "prefix/a.txt" };
        listingFailed = true;
        throw new Error("listing failed");
      }),
    });
    const queue = new OperationQueue(adapter, { warn } as unknown as Logger);
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: [],
        prefixes: ["prefix/"],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForCondition(() => getStarted && listingFailed);
      expect(queue.reports.find((item) => item.id === report.id)?.status).toBe("running");
      expect(warn).not.toHaveBeenCalled();

      finishBody.resolve();
      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "prefix", "a.txt"), "utf8")).toBe("hello");
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "failed",
          succeeded: 1,
          failed: 1,
          details: [
            expect.objectContaining({
              key: "prefix/a.txt",
              status: "succeeded",
            }),
          ],
        }),
      );
      expect(warn).toHaveBeenCalledWith(
        "Operation failed: download",
        expect.objectContaining({ message: "listing failed" }),
      );
    } finally {
      finishBody.resolve();
      await rm(root, { recursive: true, force: true });
    }
  });

  it("normalizes rename plans before conflict checks or copy calls", async () => {
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(async function* () {
        yield { key: " old-prefix/b.txt", size: 7 };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(" conn ", {
      sourceBucket: " source ",
      destinationBucket: " dest ",
      sourcePrefix: " old/",
      destinationPrefix: " new/",
      remoteConflictPolicy: "overwrite",
      items: [
        {
          sourceKey: " old/a.txt ",
          destinationKey: " new/a.txt ",
          size: 5,
          deleteOriginalAfterCopy: true,
        },
      ],
      prefixItems: [{ sourcePrefix: " old-prefix/", destinationPrefix: " new-prefix/" }],
      requiresMultipartCopy: true,
      warning: " copy then delete ",
    });

    await waitForReport(queue, report.id);

    expect(adapter.copyObject).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        connectionId: "conn",
        sourceBucket: "source",
        sourceKey: " old/a.txt ",
        destinationBucket: "dest",
        destinationKey: " new/a.txt ",
        size: 5,
      }),
    );
    expect(adapter.listObjectsRecursive).toHaveBeenCalledWith(
      "conn",
      "source",
      " old-prefix/",
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(adapter.copyObject).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        connectionId: "conn",
        sourceBucket: "source",
        sourceKey: " old-prefix/b.txt",
        destinationBucket: "dest",
        destinationKey: " new-prefix/b.txt",
        size: 7,
      }),
    );
    expect(adapter.deleteObjects).toHaveBeenNthCalledWith(
      1,
      "conn",
      "source",
      [" old/a.txt "],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
  });

  it("rejects malformed rename plans before reports or provider calls", async () => {
    const adapter = makeAdapter();
    const queue = new OperationQueue(adapter, makeLogger());
    const validPlan = {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [
        {
          sourceKey: "old/a.txt",
          destinationKey: "new/a.txt",
          size: 5,
          deleteOriginalAfterCopy: true,
        },
      ],
      prefixItems: [{ sourcePrefix: "old/", destinationPrefix: "new/" }],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    };

    await expect(queue.startRename(" ", validPlan)).rejects.toThrow(
      "Connection id must not be empty",
    );
    await expect(queue.startRename(connectionId, undefined)).rejects.toThrow(
      "Rename plan must be an object",
    );
    await expect(
      queue.startRename(connectionId, { ...validPlan, remoteConflictPolicy: "rename" }),
    ).rejects.toThrow("Remote conflict policy is invalid");
    await expect(
      queue.startRename(connectionId, { ...validPlan, operation: "sync" }),
    ).rejects.toThrow("Remote copy operation is invalid");
    await expect(
      queue.startRename(connectionId, { ...validPlan, sourceBucket: 123 }),
    ).rejects.toThrow("Source bucket must be a string");
    await expect(
      queue.startRename(connectionId, { ...validPlan, destinationBucket: 123 }),
    ).rejects.toThrow("Destination bucket must be a string");
    await expect(queue.startRename(connectionId, { ...validPlan, items: {} })).rejects.toThrow(
      "Rename items must be an array",
    );
    await expect(
      queue.startRename(connectionId, {
        ...validPlan,
        items: ["old/a.txt"],
      }),
    ).rejects.toThrow("Rename items must contain only objects");
    await expect(
      queue.startRename(connectionId, {
        ...validPlan,
        items: [{ ...validPlan.items[0], sourceKey: 123 }],
      }),
    ).rejects.toThrow("Object key must be a string");
    await expect(
      queue.startRename(connectionId, {
        ...validPlan,
        items: [{ ...validPlan.items[0], sourceKey: "" }],
      }),
    ).rejects.toThrow("Object key must not be empty");
    await expect(
      queue.startRename(connectionId, {
        ...validPlan,
        items: [{ ...validPlan.items[0], destinationKey: 123 }],
      }),
    ).rejects.toThrow("Destination object key must be a string");
    await expect(
      queue.startRename(connectionId, {
        ...validPlan,
        items: [{ ...validPlan.items[0], destinationKey: "" }],
      }),
    ).rejects.toThrow("Destination object key must not be empty");
    await expect(
      queue.startRename(connectionId, {
        ...validPlan,
        items: [{ sourceKey: "old/a.txt", destinationKey: "new/a.txt", size: 5 }],
      }),
    ).rejects.toThrow("Rename items must declare whether to delete the original after copy");
    await expect(
      queue.startRename(connectionId, {
        ...validPlan,
        items: [{ ...validPlan.items[0], size: -1 }],
      }),
    ).rejects.toThrow("Object size must be a non-negative number");
    await expect(
      queue.startRename(connectionId, {
        ...validPlan,
        items: [{ ...validPlan.items[0], deleteOriginalAfterCopy: false }],
      }),
    ).rejects.toThrow("Rename item delete behavior must match the remote copy operation");
    await expect(
      queue.startRename(connectionId, {
        ...validPlan,
        prefixItems: {},
      }),
    ).rejects.toThrow("Rename prefix items must be an array");
    await expect(
      queue.startRename(connectionId, {
        ...validPlan,
        prefixItems: ["old/"],
      }),
    ).rejects.toThrow("Rename prefix items must contain only objects");
    await expect(
      queue.startRename(connectionId, {
        ...validPlan,
        prefixItems: [{ sourcePrefix: 123, destinationPrefix: "new/" }],
      }),
    ).rejects.toThrow("Source prefix must be a string");
    await expect(
      queue.startRename(connectionId, {
        ...validPlan,
        prefixItems: [{ sourcePrefix: "", destinationPrefix: "" }],
      }),
    ).rejects.toThrow("Source prefix must not be empty");
    await expect(
      queue.startRename(connectionId, {
        ...validPlan,
        prefixItems: [{ sourcePrefix: "old/", destinationPrefix: 123 }],
      }),
    ).rejects.toThrow("Destination prefix must be a string");
    await expect(
      queue.startRename(connectionId, { ...validPlan, requiresMultipartCopy: "false" }),
    ).rejects.toThrow("Requires multipart copy must be a boolean");
    await expect(queue.startRename(connectionId, { ...validPlan, warning: 123 })).rejects.toThrow(
      "Rename warning must be a string",
    );
    await expect(
      queue.startRename(connectionId, { ...validPlan, sourcePrefix: 123 }),
    ).rejects.toThrow("Source prefix must be a string");
    await expect(
      queue.startRename(connectionId, { ...validPlan, sourcePrefix: " " }),
    ).rejects.toThrow("Source prefix must not be empty");
    await expect(
      queue.startRename(connectionId, { ...validPlan, destinationPrefix: 123 }),
    ).rejects.toThrow("Destination prefix must be a string");
    await expect(
      queue.startRename(connectionId, { ...validPlan, destinationPrefix: " " }),
    ).rejects.toThrow("Destination prefix must not be empty");
    await expect(
      queue.startRename(connectionId, { ...validPlan, items: [], prefixItems: [] }),
    ).rejects.toThrow("Rename plan must include at least one object or prefix");
    await expect(
      queue.startRename(connectionId, {
        sourceBucket: validPlan.sourceBucket,
        destinationBucket: validPlan.destinationBucket,
        remoteConflictPolicy: validPlan.remoteConflictPolicy,
        items: [],
        requiresMultipartCopy: validPlan.requiresMultipartCopy,
        warning: validPlan.warning,
      }),
    ).rejects.toThrow("Rename plan must include at least one object or prefix");

    expect(queue.reports).toHaveLength(0);
    expect(adapter.headObject).not.toHaveBeenCalled();
    expect(adapter.copyObject).not.toHaveBeenCalled();
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
  });

  it("moves objects by copying before deleting originals", async () => {
    const adapter = makeAdapter();
    const queue = new OperationQueue(adapter, makeLogger());
    const plan: RenamePlan = {
      operation: "move",
      sourceBucket: "source",
      destinationBucket: "dest",
      items: [
        {
          sourceKey: "old/a.txt",
          destinationKey: "new/a.txt",
          size: 6 * 1024 * 1024 * 1024,
          deleteOriginalAfterCopy: true,
        },
      ],
      remoteConflictPolicy: "cancel",
      requiresMultipartCopy: true,
      warning: "copy then delete",
    };

    const report = await queue.startRename(connectionId, plan);
    await waitForReport(queue, report.id);

    expect(adapter.copyObject).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionId,
        sourceBucket: "source",
        sourceKey: "old/a.txt",
        destinationBucket: "dest",
        destinationKey: "new/a.txt",
        size: 6 * 1024 * 1024 * 1024,
        abortSignal: expect.any(AbortSignal),
      }),
    );
    expect(adapter.deleteObjects).toHaveBeenCalledWith(
      connectionId,
      "source",
      ["old/a.txt"],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(queue.reports[0]?.details[0]?.message).toContain("Copied destination");
  });

  it("moves a single object to an exact same-prefix destination key", async () => {
    const adapter = makeAdapter();
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      operation: "move",
      sourceBucket: "source",
      destinationBucket: "source",
      destinationPrefix: "api/",
      remoteConflictPolicy: "cancel",
      items: [
        {
          sourceKey: "api/meta.json",
          destinationKey: "api/schema.json",
          size: 42,
          deleteOriginalAfterCopy: true,
        },
      ],
      prefixItems: [],
      requiresMultipartCopy: false,
      warning:
        "S3 rename is copy followed by delete. The original is deleted only after its copy succeeds; partial failure may leave data in both places.",
    });
    await waitForReport(queue, report.id);

    expect(adapter.headObject).toHaveBeenCalledWith(
      connectionId,
      "source",
      "api/schema.json",
      false,
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(adapter.copyObject).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionId,
        sourceBucket: "source",
        sourceKey: "api/meta.json",
        destinationBucket: "source",
        destinationKey: "api/schema.json",
        size: 42,
        abortSignal: expect.any(AbortSignal),
      }),
    );
    expect(adapter.deleteObjects).toHaveBeenCalledWith(
      connectionId,
      "source",
      ["api/meta.json"],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        kind: "rename",
        status: "succeeded",
        succeeded: 1,
        failed: 0,
      }),
    );
  });

  it("copies objects without deleting originals", async () => {
    const adapter = makeAdapter();
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      operation: "copy",
      sourceBucket: "source",
      destinationBucket: "dest",
      items: [
        {
          sourceKey: "old/a.txt",
          destinationKey: "new/a.txt",
          size: 6 * 1024 * 1024 * 1024,
          deleteOriginalAfterCopy: false,
        },
      ],
      remoteConflictPolicy: "cancel",
      requiresMultipartCopy: true,
      warning: "copy without delete",
    });
    await waitForReport(queue, report.id);

    expect(adapter.copyObject).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionId,
        sourceBucket: "source",
        sourceKey: "old/a.txt",
        destinationBucket: "dest",
        destinationKey: "new/a.txt",
        size: 6 * 1024 * 1024 * 1024,
        abortSignal: expect.any(AbortSignal),
      }),
    );
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        kind: "copy",
        status: "succeeded",
        succeeded: 1,
      }),
    );
    expect(queue.reports[0]?.details[0]).toEqual(
      expect.objectContaining({
        message: "Copied destination; original left untouched.",
        status: "succeeded",
      }),
    );
  });

  it("moves recursive prefix objects by replacing the source prefix", async () => {
    const listObjectsRecursive = vi.fn(async function* (
      _connectionId: ConnectionId,
      _bucket: string,
      _prefix: string,
      _options: { abortSignal?: AbortSignal },
    ) {
      yield { key: "old/a.txt", size: 100 };
      yield { key: "old/nested/b.txt", size: 200 };
    });
    const adapter = makeAdapter({ listObjectsRecursive });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "cancel",
      items: [],
      prefixItems: [{ sourcePrefix: "old/", destinationPrefix: "new/" }],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });
    await waitForReport(queue, report.id);

    expect(listObjectsRecursive).toHaveBeenCalledWith(
      connectionId,
      "source",
      "old/",
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(adapter.copyObject).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        sourceKey: "old/a.txt",
        destinationKey: "new/a.txt",
        size: 100,
      }),
    );
    expect(adapter.copyObject).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        sourceKey: "old/nested/b.txt",
        destinationKey: "new/nested/b.txt",
        size: 200,
      }),
    );
    expect(adapter.deleteObjects).toHaveBeenNthCalledWith(
      1,
      connectionId,
      "source",
      ["old/a.txt"],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(adapter.deleteObjects).toHaveBeenNthCalledWith(
      2,
      connectionId,
      "source",
      ["old/nested/b.txt"],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(vi.mocked(adapter.copyObject).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(adapter.deleteObjects).mock.invocationCallOrder[0] ?? 0,
    );
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "succeeded",
        succeeded: 2,
      }),
    );
    expect(queue.reports[0]?.details).toEqual([
      expect.objectContaining({ key: "old/a.txt", targetKey: "new/a.txt" }),
      expect.objectContaining({ key: "old/nested/b.txt", targetKey: "new/nested/b.txt" }),
    ]);
  });

  it("copies recursive prefix objects without deleting originals", async () => {
    const listObjectsRecursive = vi.fn(async function* () {
      yield { key: "old/a.txt", size: 100 };
      yield { key: "old/nested/b.txt", size: 200 };
    });
    const adapter = makeAdapter({ listObjectsRecursive });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      operation: "copy",
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [],
      prefixItems: [{ sourcePrefix: "old/", destinationPrefix: "new/" }],
      requiresMultipartCopy: false,
      warning: "copy without delete",
    });

    await waitForReport(queue, report.id);

    expect(adapter.copyObject).toHaveBeenCalledTimes(2);
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports.find((item) => item.id === report.id)).toEqual(
      expect.objectContaining({
        kind: "copy",
        succeeded: 2,
        failed: 0,
      }),
    );
  });

  it("stops recursive prefix rename when the remote destination cancel policy trips", async () => {
    let yielded = 0;
    const listObjectsRecursive = vi.fn(async function* () {
      yielded += 1;
      yield { key: "old/a.txt", size: 100 };
      yielded += 1;
      yield { key: "old/b.txt", size: 200 };
    });
    const adapter = makeAdapter({
      listObjectsRecursive,
      headObject: vi.fn(async () => ({
        bucket: "dest",
        key: "new/a.txt",
        escapedKey: "new/a.txt",
        s3Uri: "s3://dest/new/a.txt",
        metadata: {},
      })),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "cancel",
      items: [],
      prefixItems: [{ sourcePrefix: "old/", destinationPrefix: "new/" }],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });
    await waitForReport(queue, report.id);

    expect(yielded).toBe(1);
    expect(adapter.copyObject).not.toHaveBeenCalled();
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "canceled",
        canceled: 1,
      }),
    );
    expect(queue.reports[0]?.details).toEqual([
      expect.objectContaining({
        key: "old/a.txt",
        targetKey: "new/a.txt",
        status: "canceled",
        message: "Destination already exists; move canceled before copy.",
      }),
    ]);
  });

  it("skips recursive prefix rename objects outside the requested source prefix", async () => {
    const listObjectsRecursive = vi.fn(async function* () {
      yield { key: "old/a.txt", size: 100 };
      yield { key: "outside/b.txt", size: 200 };
    });
    const adapter = makeAdapter({ listObjectsRecursive });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "cancel",
      items: [],
      prefixItems: [{ sourcePrefix: "old/", destinationPrefix: "new/" }],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });
    await waitForReport(queue, report.id);

    expect(adapter.copyObject).toHaveBeenCalledTimes(1);
    expect(adapter.copyObject).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceKey: "old/a.txt",
        destinationKey: "new/a.txt",
        size: 100,
      }),
    );
    expect(adapter.copyObject).not.toHaveBeenCalledWith(
      expect.objectContaining({ sourceKey: "outside/b.txt" }),
    );
    expect(adapter.deleteObjects).toHaveBeenCalledTimes(1);
    expect(adapter.deleteObjects).toHaveBeenCalledWith(
      connectionId,
      "source",
      ["old/a.txt"],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "succeeded",
        succeeded: 1,
        failed: 0,
      }),
    );
    expect(queue.reports[0]?.details).toEqual([
      expect.objectContaining({
        key: "old/a.txt",
        targetKey: "new/a.txt",
        status: "succeeded",
      }),
      expect.objectContaining({
        key: "outside/b.txt",
        status: "skipped",
        message: "Skipped object outside the requested source prefix; original was left untouched.",
      }),
    ]);
    expect(queue.reports[0]?.summary).toContain("1 skipped");
  });

  it("stops recursive prefix rename enumeration after cancellation", async () => {
    const continueListing = deferred();
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(async function* () {
        yield { key: "old/a.txt", size: 100 };
        await continueListing.promise;
        yield { key: "old/b.txt", size: 200 };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [],
      prefixItems: [{ sourcePrefix: "old/", destinationPrefix: "new/" }],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });

    await waitForCondition(() => vi.mocked(adapter.deleteObjects).mock.calls.length === 1);
    queue.cancelOperation(report.id);
    continueListing.resolve();
    await waitForReport(queue, report.id);

    expect(adapter.copyObject).toHaveBeenCalledTimes(1);
    expect(adapter.copyObject).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceKey: "old/a.txt",
        destinationKey: "new/a.txt",
        size: 100,
      }),
    );
    expect(adapter.deleteObjects).toHaveBeenCalledTimes(1);
    expect(adapter.deleteObjects).toHaveBeenCalledWith(
      connectionId,
      "source",
      ["old/a.txt"],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "canceled",
        succeeded: 1,
      }),
    );
    expect(queue.reports[0]?.details).toEqual([
      expect.objectContaining({
        key: "old/a.txt",
        targetKey: "new/a.txt",
        status: "succeeded",
      }),
    ]);
  });

  it("stops recursive prefix rename before listing the next prefix after cancellation", async () => {
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(async function* (_connectionId, _bucket, prefix) {
        if (prefix === "old/") {
          yield { key: "old/a.txt", size: 100 };
          return;
        }
        throw new Error("Second prefix should not be listed after cancellation.");
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    let canceled = false;
    queue.onChange(() => {
      const report = queue.reports.find((item) => item.kind === "rename");
      if (!canceled && report?.succeeded === 1) {
        canceled = true;
        queue.cancelOperation(report.id);
      }
    });

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [],
      prefixItems: [
        { sourcePrefix: "old/", destinationPrefix: "new/" },
        { sourcePrefix: "later/", destinationPrefix: "later-new/" },
      ],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });
    await waitForReport(queue, report.id);

    expect(adapter.listObjectsRecursive).toHaveBeenCalledTimes(1);
    expect(adapter.listObjectsRecursive).toHaveBeenCalledWith(
      connectionId,
      "source",
      "old/",
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(adapter.copyObject).toHaveBeenCalledTimes(1);
    expect(adapter.deleteObjects).toHaveBeenCalledTimes(1);
    expect(queue.reports.find((item) => item.id === report.id)).toEqual(
      expect.objectContaining({
        status: "canceled",
        succeeded: 1,
        failed: 0,
      }),
    );
  });

  it("reports recursive rename listing abort errors as canceled after operation cancellation", async () => {
    const continueListing = deferred();
    const warn = vi.fn(async () => undefined);
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(
        () =>
          ({
            [Symbol.asyncIterator]() {
              return this;
            },
            async next() {
              await continueListing.promise;
              throw new Error("provider observed rename abort");
            },
          }) as AsyncIterableIterator<{ key: string; size?: number }>,
      ) as unknown as S3Adapter["listObjectsRecursive"],
    });
    const queue = new OperationQueue(adapter, { warn } as unknown as Logger);

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [],
      prefixItems: [{ sourcePrefix: "old/", destinationPrefix: "new/" }],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });

    await waitForCondition(() => queue.reports[0]?.status === "running");
    queue.cancelOperation(report.id);
    continueListing.resolve();
    await waitForReport(queue, report.id);

    expect(queue.reports.find((item) => item.id === report.id)).toEqual(
      expect.objectContaining({
        status: "canceled",
        failed: 0,
        canceled: 0,
        summary: "rename canceled: 0 succeeded, 0 failed, 0 canceled, 0 skipped.",
      }),
    );
    expect(adapter.copyObject).not.toHaveBeenCalled();
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it("fails recursive rename reports when prefix listing fails without cancellation", async () => {
    const warn = vi.fn(async () => undefined);
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(
        () =>
          ({
            [Symbol.asyncIterator]() {
              return this;
            },
            async next() {
              throw new Error("listing failed");
            },
          }) as AsyncIterableIterator<{ key: string; size?: number }>,
      ) as unknown as S3Adapter["listObjectsRecursive"],
    });
    const queue = new OperationQueue(adapter, { warn } as unknown as Logger);

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [],
      prefixItems: [{ sourcePrefix: "old/", destinationPrefix: "new/" }],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });
    await waitForReport(queue, report.id);

    expect(adapter.copyObject).not.toHaveBeenCalled();
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports.find((item) => item.id === report.id)).toEqual(
      expect.objectContaining({
        status: "failed",
        failed: 1,
        summary: "listing failed",
      }),
    );
    expect(warn).toHaveBeenCalledWith(
      "Operation failed: rename",
      expect.objectContaining({ message: "listing failed" }),
    );
  });

  it("does not delete recursive prefix originals whose copy failed", async () => {
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(async function* () {
        yield { key: "old/a.txt", size: 100 };
        yield { key: "old/b.txt", size: 200 };
      }),
      copyObject: vi.fn(async (input: { sourceKey: string }) => {
        if (input.sourceKey === "old/a.txt") {
          throw {
            name: "AccessDenied",
            message: "Access denied",
            $metadata: { httpStatusCode: 403 },
          };
        }
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "cancel",
      items: [],
      prefixItems: [{ sourcePrefix: "old/", destinationPrefix: "new/" }],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });
    await waitForReport(queue, report.id);

    expect(adapter.deleteObjects).toHaveBeenCalledTimes(1);
    expect(adapter.deleteObjects).toHaveBeenCalledWith(
      connectionId,
      "source",
      ["old/b.txt"],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "failed",
        succeeded: 1,
        failed: 1,
      }),
    );
    expect(queue.reports[0]?.details).toEqual([
      expect.objectContaining({
        key: "old/a.txt",
        targetKey: "new/a.txt",
        status: "failed",
        error: expect.objectContaining({ category: "access-denied" }),
      }),
      expect.objectContaining({
        key: "old/b.txt",
        targetKey: "new/b.txt",
        status: "succeeded",
      }),
    ]);
  });

  it("retries only failed rename report items as concrete move items", async () => {
    let firstSourceFailure = true;
    const adapter = makeAdapter({
      copyObject: vi.fn(async (input: { sourceKey: string }) => {
        if (input.sourceKey === "old/a.txt" && firstSourceFailure) {
          firstSourceFailure = false;
          throw {
            name: "AccessDenied",
            message: "Access denied",
            $metadata: { httpStatusCode: 403 },
          };
        }
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [
        {
          sourceKey: "old/a.txt",
          destinationKey: "new/a.txt",
          size: 6 * 1024 * 1024 * 1024,
          deleteOriginalAfterCopy: true,
        },
        {
          sourceKey: "old/b.txt",
          destinationKey: "new/b.txt",
          size: 20,
          deleteOriginalAfterCopy: true,
        },
      ],
      requiresMultipartCopy: true,
      warning: "copy then delete",
    });
    await waitForReport(queue, report.id);
    expect(queue.reports[0]).toEqual(expect.objectContaining({ retryable: true }));

    const retryReport = await queue.retryOperation(report.id);
    await waitForReport(queue, retryReport.id);

    expect(adapter.copyObject).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({
        sourceKey: "old/a.txt",
        destinationKey: "new/a.txt",
        size: 6 * 1024 * 1024 * 1024,
      }),
    );
    expect(
      vi
        .mocked(adapter.copyObject)
        .mock.calls.filter(([input]) => (input as { sourceKey: string }).sourceKey === "old/b.txt"),
    ).toHaveLength(1);
    expect(adapter.deleteObjects).toHaveBeenLastCalledWith(
      connectionId,
      "source",
      ["old/a.txt"],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        kind: "rename",
        status: "succeeded",
        succeeded: 1,
        failed: 0,
      }),
    );
    expect(queue.reports[0]).toEqual(expect.not.objectContaining({ retryable: true }));
  });

  it("retries failed rename report items with unknown sizes", async () => {
    let firstSourceFailure = true;
    const adapter = makeAdapter({
      copyObject: vi.fn(async (input: { sourceKey: string }) => {
        if (input.sourceKey === "old/unknown-size.txt" && firstSourceFailure) {
          firstSourceFailure = false;
          throw {
            name: "AccessDenied",
            message: "Access denied",
            $metadata: { httpStatusCode: 403 },
          };
        }
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [
        {
          sourceKey: "old/unknown-size.txt",
          destinationKey: "new/unknown-size.txt",
          deleteOriginalAfterCopy: true,
        },
      ],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });
    await waitForReport(queue, report.id);
    expect(queue.reports[0]).toEqual(expect.objectContaining({ retryable: true }));

    const retryReport = await queue.retryOperation(report.id);
    await waitForReport(queue, retryReport.id);

    expect(adapter.copyObject).toHaveBeenNthCalledWith(
      2,
      expect.not.objectContaining({ size: expect.any(Number) }),
    );
    expect(adapter.copyObject).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        sourceKey: "old/unknown-size.txt",
        destinationKey: "new/unknown-size.txt",
      }),
    );
    expect(adapter.deleteObjects).toHaveBeenLastCalledWith(
      connectionId,
      "source",
      ["old/unknown-size.txt"],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        kind: "rename",
        status: "succeeded",
        succeeded: 1,
        failed: 0,
      }),
    );
  });

  it("falls back to the plan operation when retrying stale rename details", async () => {
    let firstSourceFailure = true;
    const adapter = makeAdapter({
      copyObject: vi.fn(async (input: { sourceKey: string }) => {
        if (input.sourceKey === "old/stale.txt" && firstSourceFailure) {
          firstSourceFailure = false;
          throw {
            name: "AccessDenied",
            message: "Access denied",
            $metadata: { httpStatusCode: 403 },
          };
        }
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      operation: "move",
      items: [
        {
          sourceKey: "old/stale.txt",
          destinationKey: "new/stale.txt",
          deleteOriginalAfterCopy: true,
        },
      ],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });
    await waitForReport(queue, report.id);
    const failed = queue.reports.find((item) => item.id === report.id);
    expect(failed).toEqual(expect.objectContaining({ status: "failed", retryable: true }));

    failed!.details[0] = {
      ...failed!.details[0]!,
      targetKey: "new/stale-retry.txt",
    };
    const retryReport = await queue.retryOperation(report.id);
    await waitForReport(queue, retryReport.id);

    expect(adapter.copyObject).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        sourceKey: "old/stale.txt",
        destinationKey: "new/stale-retry.txt",
      }),
    );
    expect(adapter.deleteObjects).toHaveBeenLastCalledWith(
      connectionId,
      "source",
      ["old/stale.txt"],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
  });

  it("rejects failed rename retry details without target keys before starting provider writes", async () => {
    const adapter = makeAdapter({
      copyObject: vi.fn(async (input: { sourceKey: string }) => {
        if (input.sourceKey === "old/a.txt") {
          throw {
            name: "AccessDenied",
            message: "Access denied",
            $metadata: { httpStatusCode: 403 },
          };
        }
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [
        {
          sourceKey: "old/a.txt",
          destinationKey: "new/a.txt",
          deleteOriginalAfterCopy: true,
        },
      ],
      prefixItems: [],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });
    await waitForReport(queue, report.id);
    const failed = queue.reports.find((item) => item.id === report.id);
    expect(failed).toEqual(expect.objectContaining({ status: "failed", retryable: true }));
    const copyCallCount = vi.mocked(adapter.copyObject).mock.calls.length;

    delete failed!.details[0]!.targetKey;

    await expect(queue.retryOperation(report.id)).rejects.toThrow(
      "Rename report has no failed object moves to retry.",
    );
    expect(adapter.copyObject).toHaveBeenCalledTimes(copyCallCount);
  });

  it("skips rename items when remote destinations exist and skip policy is selected", async () => {
    const adapter = makeAdapter({
      headObject: vi.fn(async () => ({
        bucket: "dest",
        key: "new/a.txt",
        escapedKey: "new/a.txt",
        s3Uri: "s3://dest/new/a.txt",
        metadata: {},
      })),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "skip",
      items: [
        {
          sourceKey: "old/a.txt",
          destinationKey: "new/a.txt",
          deleteOriginalAfterCopy: true,
        },
      ],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });
    await waitForReport(queue, report.id);

    expect(adapter.copyObject).not.toHaveBeenCalled();
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports[0]?.details[0]).toEqual(
      expect.objectContaining({
        status: "skipped",
        message: "Destination already exists; original was left untouched.",
      }),
    );
  });

  it("cancels rename before copy when remote destination exists and cancel policy is selected", async () => {
    const adapter = makeAdapter({
      headObject: vi.fn(async () => ({
        bucket: "dest",
        key: "new/a.txt",
        escapedKey: "new/a.txt",
        s3Uri: "s3://dest/new/a.txt",
        metadata: {},
      })),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "cancel",
      items: [
        {
          sourceKey: "old/a.txt",
          destinationKey: "new/a.txt",
          deleteOriginalAfterCopy: true,
        },
      ],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });
    await waitForReport(queue, report.id);

    expect(adapter.copyObject).not.toHaveBeenCalled();
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "canceled",
        canceled: 1,
      }),
    );
  });

  it("fails closed with a per-object detail when a rename destination check is denied", async () => {
    const adapter = makeAdapter({
      headObject: vi.fn(async () => {
        throw {
          name: "AccessDenied",
          message: "Access denied",
          $metadata: { httpStatusCode: 403, requestId: "REQ-HEAD" },
        };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [
        {
          sourceKey: "old/a.txt",
          destinationKey: "new/a.txt",
          deleteOriginalAfterCopy: true,
        },
      ],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });
    await waitForReport(queue, report.id);

    expect(adapter.copyObject).not.toHaveBeenCalled();
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "failed",
        failed: 1,
      }),
    );
    expect(queue.reports[0]?.details[0]).toEqual(
      expect.objectContaining({
        key: "old/a.txt",
        targetKey: "new/a.txt",
        status: "failed",
        message: expect.stringContaining("Could not check destination before move"),
        error: expect.objectContaining({
          category: "access-denied",
          providerRequestId: "REQ-HEAD",
        }),
      }),
    );
  });

  it("cancels rename while waiting for a destination conflict check", async () => {
    const destinationCheckGate = deferred();
    let headSignal: AbortSignal | undefined;
    const adapter = makeAdapter({
      headObject: vi.fn(async (_connectionId, _bucket, _key, _includeTags, options) => {
        headSignal = options?.abortSignal;
        await destinationCheckGate.promise;
        if (headSignal?.aborted) {
          throw new DOMException("The operation was aborted.", "AbortError");
        }
        return {
          bucket: "dest",
          key: "new/a.txt",
          escapedKey: "new/a.txt",
          s3Uri: "s3://dest/new/a.txt",
          metadata: {},
        };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [
        {
          sourceKey: "old/a.txt",
          destinationKey: "new/a.txt",
          deleteOriginalAfterCopy: true,
        },
      ],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });

    await waitForCondition(() => Boolean(headSignal));
    queue.cancelOperation(report.id);
    expect(headSignal?.aborted).toBe(true);
    destinationCheckGate.resolve();
    await waitForReport(queue, report.id);

    expect(adapter.copyObject).not.toHaveBeenCalled();
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "canceled",
        canceled: 1,
      }),
    );
    expect(queue.reports[0]?.details[0]).toEqual(
      expect.objectContaining({
        key: "old/a.txt",
        targetKey: "new/a.txt",
        status: "canceled",
        message: "Canceled before destination conflict check finished.",
      }),
    );
  });

  it("cancels rename from running notification before destination checks", async () => {
    const adapter = makeAdapter({
      headObject: vi.fn(async () => {
        throw new Error("Destination check should not start after cancellation.");
      }),
      copyObject: vi.fn(async () => {
        throw new Error("Copy should not start after cancellation.");
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    let canceled = false;
    queue.onChange(() => {
      const report = queue.reports.find((item) => item.kind === "rename");
      if (!canceled && report?.status === "running") {
        canceled = true;
        queue.cancelOperation(report.id);
      }
    });

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [
        {
          sourceKey: "old/a.txt",
          destinationKey: "new/a.txt",
          deleteOriginalAfterCopy: true,
        },
      ],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });
    await waitForReport(queue, report.id);

    expect(adapter.headObject).not.toHaveBeenCalled();
    expect(adapter.copyObject).not.toHaveBeenCalled();
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "canceled",
        succeeded: 0,
        failed: 0,
        canceled: 0,
      }),
    );
    expect(queue.reports[0]?.details).toEqual([]);
  });

  it("cancels rename after destination check before copy starts", async () => {
    const destinationCheckGate = deferred();
    let headSignal: AbortSignal | undefined;
    const adapter = makeAdapter({
      headObject: vi.fn(async (_connectionId, _bucket, _key, _includeTags, options) => {
        headSignal = options?.abortSignal;
        await destinationCheckGate.promise;
        throw {
          name: "NoSuchKey",
          message: "missing",
          $metadata: { httpStatusCode: 404 },
        };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [
        {
          sourceKey: "old/a.txt",
          destinationKey: "new/a.txt",
          deleteOriginalAfterCopy: true,
        },
      ],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });

    await waitForCondition(() => Boolean(headSignal));
    queue.cancelOperation(report.id);
    expect(headSignal?.aborted).toBe(true);
    destinationCheckGate.resolve();
    await waitForReport(queue, report.id);

    expect(adapter.headObject).toHaveBeenCalledWith(
      connectionId,
      "dest",
      "new/a.txt",
      false,
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(adapter.copyObject).not.toHaveBeenCalled();
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "canceled",
        succeeded: 0,
        failed: 0,
        canceled: 0,
      }),
    );
    expect(queue.reports[0]?.details).toEqual([]);
  });

  it("cancels rename when provider copy observes abort before finishing", async () => {
    const copyGate = deferred();
    let copySignal: AbortSignal | undefined;
    const adapter = makeAdapter({
      copyObject: vi.fn(async (input: { abortSignal?: AbortSignal }) => {
        copySignal = input.abortSignal;
        await copyGate.promise;
        if (copySignal?.aborted) {
          throw new DOMException("The operation was aborted.", "AbortError");
        }
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [
        {
          sourceKey: "old/a.txt",
          destinationKey: "new/a.txt",
          deleteOriginalAfterCopy: true,
        },
      ],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });

    await waitForCondition(() => Boolean(copySignal));
    queue.cancelOperation(report.id);
    expect(copySignal?.aborted).toBe(true);
    copyGate.resolve();
    await waitForReport(queue, report.id);

    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "canceled",
        canceled: 1,
        failed: 0,
      }),
    );
    expect(queue.reports[0]?.details[0]).toEqual(
      expect.objectContaining({
        key: "old/a.txt",
        targetKey: "new/a.txt",
        status: "canceled",
        message: "Cancel requested before move finished; original was left untouched.",
      }),
    );
  });

  it("overwrites rename destinations only after copy succeeds", async () => {
    const adapter = makeAdapter({
      headObject: vi.fn(async () => ({
        bucket: "dest",
        key: "new/a.txt",
        escapedKey: "new/a.txt",
        s3Uri: "s3://dest/new/a.txt",
        metadata: {},
      })),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [
        {
          sourceKey: "old/a.txt",
          destinationKey: "new/a.txt",
          deleteOriginalAfterCopy: true,
        },
      ],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });
    await waitForReport(queue, report.id);

    expect(adapter.copyObject).toHaveBeenCalled();
    expect(adapter.deleteObjects).toHaveBeenCalledWith(
      connectionId,
      "source",
      ["old/a.txt"],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(queue.reports[0]?.details[0]?.status).toBe("succeeded");
  });

  it("reports rename failures when destination copy succeeds but original delete fails", async () => {
    const adapter = makeAdapter({
      deleteObjects: vi.fn(async (_connectionId, _bucket, keys: string[]) =>
        keys.map((key) => ({
          key,
          status: "failed" as const,
          message: "The provider denied delete.",
          error: {
            category: "access-denied" as const,
            title: "Permission denied",
            message: "The provider denied delete.",
            hint: "Check that the credentials allow s3:DeleteObject for the selected key or prefix.",
          },
        })),
      ),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [
        {
          sourceKey: "old/a.txt",
          destinationKey: "new/a.txt",
          deleteOriginalAfterCopy: true,
        },
      ],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });

    await waitForReport(queue, report.id);

    expect(adapter.copyObject).toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "failed",
        succeeded: 0,
        failed: 1,
      }),
    );
    expect(queue.reports[0]?.details[0]).toEqual(
      expect.objectContaining({
        key: "old/a.txt",
        targetKey: "new/a.txt",
        status: "failed",
        message: expect.stringContaining("original delete failed"),
        error: expect.objectContaining({ category: "access-denied" }),
      }),
    );
  });

  it("retries rename items whose original delete threw after copy", async () => {
    let firstDeleteFailure = true;
    const adapter = makeAdapter({
      deleteObjects: vi.fn(async () => {
        if (firstDeleteFailure) {
          firstDeleteFailure = false;
          throw {
            name: "AccessDenied",
            message: "The provider denied delete.",
            $metadata: { httpStatusCode: 403, requestId: "REQ-DELETE" },
          };
        }
        return [];
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [
        {
          sourceKey: "old/a.txt",
          destinationKey: "new/a.txt",
          deleteOriginalAfterCopy: true,
        },
      ],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });

    await waitForReport(queue, report.id);

    const failedReport = queue.reports.find((item) => item.id === report.id);
    expect(failedReport).toEqual(
      expect.objectContaining({
        status: "failed",
        retryable: true,
        failed: 1,
      }),
    );
    expect(failedReport?.details[0]).toEqual(
      expect.objectContaining({
        key: "old/a.txt",
        targetKey: "new/a.txt",
        status: "failed",
        message: expect.stringContaining(
          "Copied destination, but original delete failed: The provider denied delete original after rename.",
        ),
        error: expect.objectContaining({
          category: "access-denied",
          providerRequestId: "REQ-DELETE",
        }),
      }),
    );

    const retryReport = await queue.retryOperation(report.id);
    await waitForReport(queue, retryReport.id);

    expect(adapter.copyObject).toHaveBeenCalledTimes(2);
    expect(adapter.deleteObjects).toHaveBeenCalledTimes(2);
    expect(queue.reports.find((item) => item.id === retryReport.id)).toEqual(
      expect.objectContaining({
        kind: "rename",
        status: "succeeded",
        succeeded: 1,
        failed: 0,
      }),
    );
  });

  it("reports precondition rename failures without deleting the original", async () => {
    const adapter = makeAdapter({
      copyObject: vi.fn(async () => {
        throw {
          name: "PreconditionFailed",
          message: "Object changed while copy preconditions were checked.",
          $metadata: { httpStatusCode: 412, requestId: "REQ-PRECONDITION" },
        };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [
        {
          sourceKey: "old/a.txt",
          destinationKey: "new/a.txt",
          deleteOriginalAfterCopy: true,
        },
      ],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });

    await waitForReport(queue, report.id);

    expect(adapter.copyObject).toHaveBeenCalled();
    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "failed",
        succeeded: 0,
        failed: 1,
      }),
    );
    expect(queue.reports[0]?.details[0]).toEqual(
      expect.objectContaining({
        key: "old/a.txt",
        targetKey: "new/a.txt",
        status: "failed",
        error: expect.objectContaining({
          category: "precondition-failed",
          providerRequestId: "REQ-PRECONDITION",
          hint: expect.stringContaining("original untouched"),
        }),
      }),
    );
  });

  it("queues tag edits and metadata rewrites as operation reports", async () => {
    const adapter = makeAdapter();
    const queue = new OperationQueue(adapter, makeLogger());

    const tagReport = await queue.startTagEdit({
      connectionId,
      bucket: "bucket",
      key: "manifest.json",
      tags: { env: "prod" },
    });
    const metadataReport = await queue.startMetadataRewrite({
      connectionId,
      bucket: "bucket",
      key: "manifest.json",
      contentType: "application/json",
      contentDisposition: 'attachment; filename="manifest.json"',
      contentEncoding: "gzip",
      cacheControl: "max-age=3600",
      userMetadata: {},
    });

    await waitForReport(queue, tagReport.id);
    await waitForReport(queue, metadataReport.id);

    expect(adapter.putTags).toHaveBeenCalledWith(
      connectionId,
      "bucket",
      "manifest.json",
      { env: "prod" },
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(adapter.rewriteMetadata).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionId,
        bucket: "bucket",
        key: "manifest.json",
        contentType: "application/json",
        contentDisposition: 'attachment; filename="manifest.json"',
        contentEncoding: "gzip",
        cacheControl: "max-age=3600",
        userMetadata: {},
        abortSignal: expect.any(AbortSignal),
      }),
    );
  });

  it("retries failed tag edits and metadata rewrites from live report context", async () => {
    let tagAttempts = 0;
    let metadataAttempts = 0;
    const adapter = makeAdapter({
      putTags: vi.fn(async () => {
        tagAttempts += 1;
        if (tagAttempts === 1) {
          throw {
            name: "AccessDenied",
            message: "Access denied",
            $metadata: { httpStatusCode: 403 },
          };
        }
      }),
      rewriteMetadata: vi.fn(async () => {
        metadataAttempts += 1;
        if (metadataAttempts === 1) {
          throw {
            name: "InvalidObjectState",
            message: "Restore first",
            $metadata: { httpStatusCode: 403 },
          };
        }
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const tagReport = await queue.startTagEdit({
      connectionId: " conn ",
      bucket: " bucket ",
      key: " manifest.json ",
      tags: { env: "prod" },
    });
    await waitForReport(queue, tagReport.id);
    expect(queue.reports[0]).toEqual(expect.objectContaining({ retryable: true }));

    const tagRetry = await queue.retryOperation(tagReport.id);
    await waitForReport(queue, tagRetry.id);
    expect(adapter.putTags).toHaveBeenNthCalledWith(
      2,
      connectionId,
      "bucket",
      " manifest.json ",
      { env: "prod" },
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({ kind: "tag-edit", status: "succeeded" }),
    );

    const metadataReport = await queue.startMetadataRewrite({
      connectionId: " conn ",
      bucket: " bucket ",
      key: " manifest.json ",
      contentType: " application/json ",
      userMetadata: { "x-amz-meta-owner": "ops" },
    });
    await waitForReport(queue, metadataReport.id);
    expect(queue.reports[0]).toEqual(expect.objectContaining({ retryable: true }));

    const metadataRetry = await queue.retryOperation(metadataReport.id);
    await waitForReport(queue, metadataRetry.id);
    expect(adapter.rewriteMetadata).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        connectionId,
        bucket: "bucket",
        key: " manifest.json ",
        contentType: "application/json",
        userMetadata: { owner: "ops" },
        abortSignal: expect.any(AbortSignal),
      }),
    );
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({ kind: "metadata-rewrite", status: "succeeded" }),
    );
  });

  it("normalizes tag and metadata write inputs before provider calls", async () => {
    const adapter = makeAdapter();
    const queue = new OperationQueue(adapter, makeLogger());

    const tagReport = await queue.startTagEdit({
      connectionId: " conn ",
      bucket: " bucket ",
      key: " manifest.json ",
      tags: { env: "prod" },
    });
    const metadataReport = await queue.startMetadataRewrite({
      connectionId: " conn ",
      bucket: " bucket ",
      key: " manifest.json ",
      storageClass: " STANDARD ",
      contentType: " application/json ",
      contentDisposition: 42,
      contentEncoding: " ",
      cacheControl: " max-age=3600 ",
      userMetadata: { " x-amz-meta-owner ": "ops" },
    });

    await waitForReport(queue, tagReport.id);
    await waitForReport(queue, metadataReport.id);

    expect(adapter.putTags).toHaveBeenCalledWith(
      connectionId,
      "bucket",
      " manifest.json ",
      { env: "prod" },
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(adapter.rewriteMetadata).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionId,
        bucket: "bucket",
        key: " manifest.json ",
        storageClass: "STANDARD",
        contentType: "application/json",
        contentDisposition: undefined,
        contentEncoding: undefined,
        cacheControl: "max-age=3600",
        userMetadata: { owner: "ops" },
      }),
    );
  });

  it("rejects malformed tag and metadata write inputs before provider calls", async () => {
    const adapter = makeAdapter();
    const queue = new OperationQueue(adapter, makeLogger());

    await expect(queue.startMetadataRewrite(undefined)).rejects.toThrow(
      "Metadata rewrite input must be an object",
    );
    await expect(queue.startTagEdit(undefined)).rejects.toThrow("Tag edit input must be an object");
    await expect(
      queue.startTagEdit({
        connectionId,
        bucket: 123,
        key: "manifest.json",
        tags: { env: "prod" },
      }),
    ).rejects.toThrow("Bucket must be a string");
    await expect(
      queue.startTagEdit({
        connectionId,
        bucket: "bucket",
        key: 123,
        tags: { env: "prod" },
      }),
    ).rejects.toThrow("Object key must be a string");
    await expect(
      queue.startTagEdit({
        connectionId,
        bucket: "bucket",
        key: "",
        tags: { env: "prod" },
      }),
    ).rejects.toThrow("Object key must not be empty");
    await expect(
      queue.startTagEdit({
        connectionId,
        bucket: "bucket",
        key: "manifest.json",
        tags: [],
      }),
    ).rejects.toThrow("Tags must be an object");
    await expect(
      queue.startTagEdit({
        connectionId,
        bucket: "bucket",
        key: "manifest.json",
        tags: { env: 123 },
      }),
    ).rejects.toThrow("Tags values must be strings");
    await expect(
      queue.startTagEdit({
        connectionId,
        bucket: "bucket",
        key: "manifest.json",
        tags: { " ": "prod" },
      }),
    ).rejects.toThrow("Tag keys cannot be empty");
    await expect(
      queue.startTagEdit({
        connectionId,
        bucket: "bucket",
        key: "manifest.json",
        tags: { Env: "stage", env: "prod" },
      }),
    ).rejects.toThrow("Tag keys are case-insensitive and must be unique");
    await expect(
      queue.startTagEdit({
        connectionId,
        bucket: "bucket",
        key: "manifest.json",
        tags: Object.fromEntries(
          Array.from({ length: 11 }, (_item, index) => [`tag${index}`, "value"]),
        ),
      }),
    ).rejects.toThrow("at most 10 tags");
    await expect(
      queue.startMetadataRewrite({
        connectionId,
        bucket: 123,
        key: "manifest.json",
        userMetadata: {},
      }),
    ).rejects.toThrow("Bucket must be a string");
    await expect(
      queue.startMetadataRewrite({
        connectionId,
        bucket: "bucket",
        key: 123,
        userMetadata: {},
      }),
    ).rejects.toThrow("Object key must be a string");
    await expect(
      queue.startMetadataRewrite({
        connectionId,
        bucket: "bucket",
        key: "",
        userMetadata: {},
      }),
    ).rejects.toThrow("Object key must not be empty");
    await expect(
      queue.startMetadataRewrite({
        connectionId,
        bucket: "bucket",
        key: "manifest.json",
        userMetadata: [],
      }),
    ).rejects.toThrow("User metadata must be an object");
    await expect(
      queue.startMetadataRewrite({
        connectionId,
        bucket: "bucket",
        key: "manifest.json",
        userMetadata: { " ": "ops" },
      }),
    ).rejects.toThrow("User metadata keys must not be empty");
    await expect(
      queue.startMetadataRewrite({
        connectionId,
        bucket: "bucket",
        key: "manifest.json",
        userMetadata: { "x-amz-meta-owner": "ops", Owner: "platform" },
      }),
    ).rejects.toThrow("User metadata keys are case-insensitive and must be unique");
    await expect(
      queue.startMetadataRewrite({
        connectionId,
        bucket: "bucket",
        key: "manifest.json",
        userMetadata: { owner: 123 },
      }),
    ).rejects.toThrow("User metadata values must be strings");

    expect(adapter.putTags).not.toHaveBeenCalled();
    expect(adapter.rewriteMetadata).not.toHaveBeenCalled();
    expect(queue.reports).toHaveLength(0);
  });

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

  it("reports simple write-operation aborts as canceled instead of failed", async () => {
    const startGate = deferred();
    const releaseGate = deferred();
    let tagSignal: AbortSignal | undefined;
    const adapter = makeAdapter({
      putTags: vi.fn(async (_connectionId, _bucket, _key, _tags, options) => {
        tagSignal = options?.abortSignal;
        startGate.resolve();
        await releaseGate.promise;
        if (tagSignal?.aborted) {
          throw new DOMException("The operation was aborted.", "AbortError");
        }
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startTagEdit({
      connectionId,
      bucket: "bucket",
      key: "manifest.json",
      tags: { env: "prod" },
    });

    await startGate.promise;
    queue.cancelOperation(report.id);
    expect(tagSignal?.aborted).toBe(true);
    releaseGate.resolve();
    await waitForReport(queue, report.id);

    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "canceled",
        canceled: 1,
        failed: 0,
      }),
    );
    expect(queue.reports[0]?.details[0]).toEqual(
      expect.objectContaining({
        key: "manifest.json",
        status: "canceled",
        message: "Canceled before operation finished.",
      }),
    );
  });

  it("does not start queued simple write operations after cancellation", async () => {
    const releaseGate = deferred();
    const activeKeys = new Set<string>();
    const adapter = makeAdapter({
      putTags: vi.fn(async (_connectionId, _bucket, key) => {
        if (key === "queued.json") {
          throw new Error("Queued write should not start.");
        }
        activeKeys.add(key);
        await releaseGate.promise;
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    const activeReports = await Promise.all(
      Array.from({ length: connectionConcurrency() }, (_item, index) =>
        queue.startTagEdit({
          connectionId,
          bucket: "bucket",
          key: `active-${index}.json`,
          tags: { env: "prod" },
        }),
      ),
    );
    await waitForCondition(() => activeKeys.size === connectionConcurrency());

    const queuedReport = await queue.startTagEdit({
      connectionId,
      bucket: "bucket",
      key: "queued.json",
      tags: { env: "prod" },
    });
    queue.cancelOperation(queuedReport.id);
    releaseGate.resolve();

    await Promise.all(activeReports.map((report) => waitForReport(queue, report.id)));
    await waitForReport(queue, queuedReport.id);

    const queued = queue.reports.find((report) => report.id === queuedReport.id);
    expect(adapter.putTags).not.toHaveBeenCalledWith(
      connectionId,
      "bucket",
      "queued.json",
      expect.anything(),
      expect.anything(),
    );
    expect(queued).toEqual(
      expect.objectContaining({
        status: "canceled",
        canceled: 1,
        failed: 0,
      }),
    );
    expect(queued?.details[0]).toEqual(
      expect.objectContaining({
        key: "queued.json",
        status: "canceled",
        message: "Canceled before operation started.",
      }),
    );
  });

  it("cancels simple write operations from the queued notification before running", async () => {
    const adapter = makeAdapter({
      putTags: vi.fn(async () => {
        throw new Error("Provider write should not start after queued cancellation.");
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    let canceled = false;
    queue.onChange(() => {
      const report = queue.reports.find((item) => item.summary === "Tag edit queued.");
      if (!canceled && report?.status === "queued") {
        canceled = true;
        queue.cancelOperation(report.id);
      }
    });

    const report = await queue.startTagEdit({
      connectionId,
      bucket: "bucket",
      key: "queued-notification-cancel.json",
      tags: { env: "prod" },
    });
    await waitForReport(queue, report.id);

    expect(adapter.putTags).not.toHaveBeenCalled();
    expect(queue.reports.find((item) => item.id === report.id)).toEqual(
      expect.objectContaining({
        status: "canceled",
        canceled: 1,
        failed: 0,
      }),
    );
    expect(queue.reports.find((item) => item.id === report.id)?.details[0]).toEqual(
      expect.objectContaining({
        key: "queued-notification-cancel.json",
        status: "canceled",
        message: "Canceled before operation started.",
      }),
    );
  });

  it("cancels simple write operations from the running notification before provider calls", async () => {
    const adapter = makeAdapter({
      putTags: vi.fn(async () => {
        throw new Error("Provider write should not start after immediate cancellation.");
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    let canceled = false;
    queue.onChange(() => {
      const report = queue.reports.find((item) => item.summary === "Tag edit queued.");
      if (!canceled && report?.status === "running") {
        canceled = true;
        queue.cancelOperation(report.id);
      }
    });

    const report = await queue.startTagEdit({
      connectionId,
      bucket: "bucket",
      key: "immediate-cancel.json",
      tags: { env: "prod" },
    });
    await waitForReport(queue, report.id);

    expect(adapter.putTags).not.toHaveBeenCalled();
    expect(queue.reports.find((item) => item.id === report.id)).toEqual(
      expect.objectContaining({
        status: "canceled",
        canceled: 1,
        failed: 0,
        details: [
          expect.objectContaining({
            key: "immediate-cancel.json",
            status: "canceled",
            message: "Canceled before operation started.",
          }),
        ],
      }),
    );
  });

  it("reports simple write operations as succeeded when the provider ignores abort and completes", async () => {
    const startGate = deferred();
    const releaseGate = deferred();
    let tagSignal: AbortSignal | undefined;
    const adapter = makeAdapter({
      putTags: vi.fn(async (_connectionId, _bucket, _key, _tags, options) => {
        tagSignal = options?.abortSignal;
        startGate.resolve();
        await releaseGate.promise;
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startTagEdit({
      connectionId,
      bucket: "bucket",
      key: "manifest.json",
      tags: { env: "prod" },
    });

    await startGate.promise;
    queue.cancelOperation(report.id);
    expect(tagSignal?.aborted).toBe(true);
    releaseGate.resolve();
    await waitForReport(queue, report.id);

    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "succeeded",
        succeeded: 1,
        canceled: 0,
        failed: 0,
      }),
    );
    expect(queue.reports[0]?.details[0]).toEqual(
      expect.objectContaining({
        key: "manifest.json",
        status: "succeeded",
        message: "Tags updated.",
      }),
    );
  });

  it("does not delete the original when rename is canceled after copy finishes", async () => {
    const copyGate = deferred();
    let copySignal: AbortSignal | undefined;
    const adapter = makeAdapter({
      copyObject: vi.fn(async (input: { abortSignal?: AbortSignal }) => {
        copySignal = input.abortSignal;
        await copyGate.promise;
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());

    const report = await queue.startRename(connectionId, {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [
        {
          sourceKey: "old/a.txt",
          destinationKey: "new/a.txt",
          deleteOriginalAfterCopy: true,
        },
      ],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });

    await waitForCondition(() => Boolean(copySignal));
    queue.cancelOperation(report.id);
    expect(copySignal?.aborted).toBe(true);
    copyGate.resolve();
    await waitForReport(queue, report.id);

    expect(adapter.deleteObjects).not.toHaveBeenCalled();
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "canceled",
        canceled: 1,
      }),
    );
    expect(queue.reports[0]?.details[0]?.message).toContain("original was left untouched");
  });

  it("downloads objects through a part file, verifies MD5, and records completion", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
      });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const registry = makePartialRegistry();
    const queue = new OperationQueue(adapter, makeLogger(), registry);
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["folder/hello.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "folder", "hello.txt"), "utf8")).toBe("hello");
      expect(send.mock.calls[0]?.[0]?.input.ChecksumMode).toBe("ENABLED");
      expect(registry.register).toHaveBeenCalledWith(join(root, "folder", "hello.txt.part"));
      expect(registry.unregister).toHaveBeenCalledWith(join(root, "folder", "hello.txt.part"));
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          bytesDone: 5,
          message: "Download complete.",
        }),
      );
      expect(queue.reports[0]?.summary).toContain("1 succeeded");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("treats malformed provider download content length as an unknown total", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-malformed-length-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: "5" as unknown as number })
      .mockResolvedValueOnce({ Body: Readable.from(["hello"]) });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const registry = makePartialRegistry();
    const queue = new OperationQueue(adapter, makeLogger(), registry);
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["hello.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "hello.txt"), "utf8")).toBe("hello");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          bytesDone: 5,
          bytesTotal: undefined,
        }),
      );
      expect(queue.reports[0]?.summary).toContain("1 succeeded");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("ignores malformed provider integrity headers during downloads", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-malformed-integrity-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: 123,
        ChecksumSHA256: 456,
      })
      .mockResolvedValueOnce({ Body: Readable.from(["hello"]) });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["hello.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "hello.txt"), "utf8")).toBe("hello");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          bytesDone: 5,
          bytesTotal: 5,
        }),
      );
      expect(queue.reports[0]?.summary).toContain("1 succeeded");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("falls back to ETag verification when provider checksum headers are blank", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-blank-checksum-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
        ChecksumSHA256: " \t ",
      })
      .mockResolvedValueOnce({ Body: Readable.from(["hello"]) });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["hello.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "hello.txt"), "utf8")).toBe("hello");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          bytesDone: 5,
          bytesTotal: 5,
        }),
      );
      expect(queue.reports[0]?.summary).toContain("1 succeeded");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("preserves exact download destination paths with edge spaces", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-destination-spaces-"));
    const destination = join(root, " downloads ");
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
      .mockResolvedValueOnce({ Body: Readable.from(["hello"]) });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(destination, "file.txt"), "utf8")).toBe("hello");
      await expect(stat(join(root, " downloads", "file.txt"))).rejects.toThrow("ENOENT");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          destination: join(destination, "file.txt"),
          status: "succeeded",
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("does not fail successful downloads when partial registry writes fail", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-registry-fail-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
      });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const registry = {
      register: vi.fn(async () => {
        throw new Error("registry write failed");
      }),
      unregister: vi.fn(async () => {
        throw new Error("registry cleanup failed");
      }),
    };
    const queue = new OperationQueue(adapter, makeLogger(), registry);
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["folder/hello.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "folder", "hello.txt"), "utf8")).toBe("hello");
      expect(registry.register).toHaveBeenCalledWith(join(root, "folder", "hello.txt.part"));
      expect(registry.unregister).toHaveBeenCalledWith(join(root, "folder", "hello.txt.part"));
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          message: "Download complete.",
        }),
      );
      expect(queue.reports[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          succeeded: 1,
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("downloads a single object to an exact selected file path", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-file-"));
    const finalPath = join(root, "custom-name.txt");
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
      });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const registry = makePartialRegistry();
    const queue = new OperationQueue(adapter, makeLogger(), registry);
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["folder/hello.txt"],
        prefixes: [],
        destination: finalPath,
        destinationKind: "file",
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(finalPath, "utf8")).toBe("hello");
      expect(registry.register).toHaveBeenCalledWith(`${finalPath}.part`);
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          destination: finalPath,
          status: "succeeded",
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("fails downloads safely when the provider returns no readable body", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-missing-body-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({});
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const registry = makePartialRegistry();
    const queue = new OperationQueue(adapter, makeLogger(), registry);
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["broken.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          message: "Provider did not return a readable object body.",
        }),
      );
      expect(queue.reports[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          failed: 1,
        }),
      );
      await expect(stat(join(root, "broken.txt"))).rejects.toThrow("ENOENT");
      await expect(stat(join(root, "broken.txt.part"))).rejects.toThrow("ENOENT");
      expect(registry.register).toHaveBeenCalledWith(join(root, "broken.txt.part"));
      expect(registry.unregister).toHaveBeenCalledWith(join(root, "broken.txt.part"));
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("downloads provider web streams, byte views, iterable objects, blobs, and raw bodies", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-body-shapes-"));
    const webBody = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(Buffer.from("hello"));
        controller.close();
      },
    });
    const arrayBufferBody = new TextEncoder().encode("hello").buffer;
    const dataViewBytes = new TextEncoder().encode("hello");
    const dataViewBody = new DataView(
      dataViewBytes.buffer,
      dataViewBytes.byteOffset,
      dataViewBytes.byteLength,
    );
    const asyncIterableBody = (async function* () {
      yield new TextEncoder().encode("he").buffer;
      const bytes = new TextEncoder().encode("llo");
      yield new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    })();
    const syncBytes = new TextEncoder().encode("he");
    const syncIterableBody = [
      new DataView(syncBytes.buffer, syncBytes.byteOffset, syncBytes.byteLength),
      "llo",
    ];
    const callableAsyncIterableBody = Object.assign(
      function callableAsyncIterableBody() {
        return undefined;
      },
      {
        async *[Symbol.asyncIterator]() {
          yield Buffer.from("he");
          yield Buffer.from("llo");
        },
      },
    );
    const callableSyncIterableBody = Object.assign(
      function callableSyncIterableBody() {
        return undefined;
      },
      {
        *[Symbol.iterator]() {
          yield Buffer.from("he");
          yield "llo";
        },
      },
    );
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: webBody,
      })
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: Uint8Array.from(Buffer.from("hello")),
      })
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: Buffer.from("hello"),
      })
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: arrayBufferBody,
      })
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: dataViewBody,
      })
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: asyncIterableBody,
      })
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: syncIterableBody,
      })
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: callableAsyncIterableBody,
      })
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: callableSyncIterableBody,
      })
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: new Blob(["hello"]),
      })
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: "hello",
      });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const registry = makePartialRegistry();
    const queue = new OperationQueue(adapter, makeLogger(), registry);
    try {
      const webReport = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["web.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, webReport.id);

      const bytesReport = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["bytes.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, bytesReport.id);

      const bufferReport = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["buffer.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, bufferReport.id);

      const arrayBufferReport = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["array-buffer.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, arrayBufferReport.id);

      const dataViewReport = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["data-view.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, dataViewReport.id);

      const asyncIterableReport = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["async-iterable.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, asyncIterableReport.id);

      const syncIterableReport = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["sync-iterable.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, syncIterableReport.id);

      const callableAsyncIterableReport = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["callable-async-iterable.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, callableAsyncIterableReport.id);

      const callableSyncIterableReport = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["callable-sync-iterable.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, callableSyncIterableReport.id);

      const blobReport = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["blob.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, blobReport.id);

      const stringReport = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["string.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, stringReport.id);

      expect(await readFile(join(root, "web.txt"), "utf8")).toBe("hello");
      expect(await readFile(join(root, "bytes.txt"), "utf8")).toBe("hello");
      expect(await readFile(join(root, "buffer.txt"), "utf8")).toBe("hello");
      expect(await readFile(join(root, "array-buffer.txt"), "utf8")).toBe("hello");
      expect(await readFile(join(root, "data-view.txt"), "utf8")).toBe("hello");
      expect(await readFile(join(root, "async-iterable.txt"), "utf8")).toBe("hello");
      expect(await readFile(join(root, "sync-iterable.txt"), "utf8")).toBe("hello");
      expect(await readFile(join(root, "callable-async-iterable.txt"), "utf8")).toBe("hello");
      expect(await readFile(join(root, "callable-sync-iterable.txt"), "utf8")).toBe("hello");
      expect(await readFile(join(root, "blob.txt"), "utf8")).toBe("hello");
      expect(await readFile(join(root, "string.txt"), "utf8")).toBe("hello");
      expect(queue.transfers.map((transfer) => transfer.status)).toEqual([
        "succeeded",
        "succeeded",
        "succeeded",
        "succeeded",
        "succeeded",
        "succeeded",
        "succeeded",
        "succeeded",
        "succeeded",
        "succeeded",
        "succeeded",
      ]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("fails downloads safely when iterable provider bodies yield unsupported chunks", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-bad-chunk-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 1,
      })
      .mockResolvedValueOnce({
        Body: [{ unexpected: true }],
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
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["bad-chunk.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          message: "Provider returned unsupported object body chunk.",
        }),
      );
      await expect(readFile(join(root, "bad-chunk.txt"), "utf8")).rejects.toThrow("ENOENT");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("fails downloads safely when Node stream bodies yield unsupported chunks", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-bad-stream-chunk-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 1,
      })
      .mockResolvedValueOnce({
        Body: Readable.from([{ unexpected: true }], { objectMode: true }),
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
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["bad-stream-chunk.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          message: "Provider returned unsupported object body chunk.",
        }),
      );
      expect(queue.reports[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          failed: 1,
        }),
      );
      await expect(readFile(join(root, "bad-stream-chunk.txt"), "utf8")).rejects.toThrow("ENOENT");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("sanitizes reserved local path names while preserving the prefix tree", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-reserved-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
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
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["prefix/NUL.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "prefix", "_"), "utf8")).toBe("hello");
      await expect(stat(join(root, "prefix", "NUL.txt"))).rejects.toThrow("ENOENT");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          destination: join(root, "prefix", "_"),
          status: "succeeded",
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("maps separator-only object keys to a safe local placeholder file", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-separator-key-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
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
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["/"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "_"), "utf8")).toBe("hello");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          destination: join(root, "_"),
          status: "succeeded",
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("prefers S3 additional SHA256 checksums over ETag verification", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-checksum-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"00000000000000000000000000000000"',
        ChecksumSHA256: "LPJNul+wow4m6DsqxbninhsWHlwfp0JecwQzYpOLmCQ=",
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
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
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["hello.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "hello.txt"), "utf8")).toBe("hello");
      expect(queue.transfers[0]?.status).toBe("succeeded");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("verifies S3 additional CRC checksums before accepting downloads", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-crc-checksum-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"00000000000000000000000000000000"',
        ChecksumCRC32C: "mnG7TA==",
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
      })
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"00000000000000000000000000000000"',
        ChecksumCRC32: "NhCmhg==",
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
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
      const crc32cReport = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["crc32c.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, crc32cReport.id);

      const crc32Report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["crc32.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, crc32Report.id);

      expect(await readFile(join(root, "crc32c.txt"), "utf8")).toBe("hello");
      expect(await readFile(join(root, "crc32.txt"), "utf8")).toBe("hello");
      expect(queue.transfers.map((transfer) => transfer.status)).toEqual([
        "succeeded",
        "succeeded",
      ]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("fails downloads with mismatched S3 additional checksums", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-checksum-fail-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ChecksumSHA1: "AAAAAAAAAAAAAAAAAAAAAAAAAAA=",
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
      });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const registry = makePartialRegistry();
    const queue = new OperationQueue(adapter, makeLogger(), registry);
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["hello.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          message: expect.stringContaining("sha1 checksum"),
        }),
      );
      await expect(stat(join(root, "hello.txt.part"))).rejects.toThrow("ENOENT");
      expect(registry.unregister).toHaveBeenCalledWith(join(root, "hello.txt.part"));
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("fails downloads with mismatched single-part MD5 ETags", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-md5-fail-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"00000000000000000000000000000000"',
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
      });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const registry = makePartialRegistry();
    const queue = new OperationQueue(adapter, makeLogger(), registry);
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["hello.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          message: expect.stringContaining("single-part MD5 ETag"),
        }),
      );
      await expect(stat(join(root, "hello.txt.part"))).rejects.toThrow("ENOENT");
      await expect(stat(join(root, "hello.txt"))).rejects.toThrow("ENOENT");
      expect(registry.unregister).toHaveBeenCalledWith(join(root, "hello.txt.part"));
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("fails truncated downloads when received bytes do not match Content-Length", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-length-fail-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["hel"]),
      });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const registry = makePartialRegistry();
    const queue = new OperationQueue(adapter, makeLogger(), registry);
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["hello.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          message: "Downloaded byte count 3 did not match expected 5.",
          bytesDone: 3,
        }),
      );
      await expect(stat(join(root, "hello.txt.part"))).resolves.toBeDefined();
      await expect(stat(join(root, "hello.txt"))).rejects.toThrow("ENOENT");
      expect(registry.unregister).not.toHaveBeenCalled();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("unregisters missing failed-download part paths when cleanup registry rejects", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-missing-failed-part-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
      .mockRejectedValueOnce(new Error("provider read failed"));
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const registry = makePartialRegistry();
    vi.mocked(registry.unregister).mockRejectedValueOnce(new Error("registry cleanup failed"));
    const queue = new OperationQueue(adapter, makeLogger(), registry);
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["missing-part.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      const partPath = join(root, "missing-part.txt.part");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          message: "provider read failed",
          destination: join(root, "missing-part.txt"),
        }),
      );
      await expect(stat(partPath)).rejects.toThrow("ENOENT");
      expect(registry.register).toHaveBeenCalledWith(partPath);
      expect(registry.unregister).toHaveBeenCalledWith(partPath);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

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

  it("does not overwrite existing files when conflict policy is unresolved ask", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-conflict-"));
    const send = vi.fn().mockResolvedValueOnce({ ContentLength: 5 });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    try {
      await writeFile(join(root, "file.txt"), "local");

      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "ask",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "file.txt"), "utf8")).toBe("local");
      expect(queue.transfers[0]?.status).toBe("failed");
      expect(queue.transfers[0]?.message).toContain("no conflict policy");
      expect(send).toHaveBeenCalledTimes(1);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("overwrites existing regular files when local conflict policy is overwrite", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-conflict-overwrite-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
      .mockResolvedValueOnce({ Body: Readable.from(["hello"]) });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    try {
      await writeFile(join(root, "file.txt"), "local");

      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "file.txt"), "utf8")).toBe("hello");
      expect(send).toHaveBeenCalledTimes(2);
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          destination: join(root, "file.txt"),
          status: "succeeded",
        }),
      );
      expect(queue.reports[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          succeeded: 1,
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("reports skipped downloads when local conflict policy is skip", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-conflict-skip-"));
    const send = vi.fn().mockResolvedValueOnce({ ContentLength: 5 });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    try {
      await writeFile(join(root, "file.txt"), "local");

      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "skip",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "file.txt"), "utf8")).toBe("local");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "skipped",
          message: "Skipped existing local file.",
        }),
      );
      expect(queue.reports[0]).toEqual(
        expect.objectContaining({
          status: "skipped",
          summary: expect.stringContaining("1 skipped"),
        }),
      );
      expect(queue.reports[0]?.details[0]).toEqual(
        expect.objectContaining({
          status: "skipped",
          message: "Skipped existing local file.",
        }),
      );
      expect(send).toHaveBeenCalledTimes(1);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("fails safely when local conflict rename cannot find a free path", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-conflict-rename-full-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
      .mockResolvedValueOnce({ Body: Readable.from(["hello"]) });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    try {
      await writeFile(join(root, "file.txt"), "local");
      const occupiedNames = Array.from({ length: 9_999 }, (_, index) =>
        join(root, `file (${index + 1}).txt`),
      );
      for (let index = 0; index < occupiedNames.length; index += 250) {
        await Promise.all(
          occupiedNames.slice(index, index + 250).map((path) => writeFile(path, "existing")),
        );
      }

      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "rename",
      });

      await waitForReport(queue, report.id, 5_000);

      expect(send).toHaveBeenCalledTimes(1);
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          message: "Could not find a non-conflicting local file name.",
        }),
      );
      expect(queue.reports[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          failed: 1,
        }),
      );
      await expect(stat(join(root, "file.txt.part"))).rejects.toThrow("ENOENT");
      expect(await readFile(join(root, "file.txt"), "utf8")).toBe("local");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("reports canceled downloads when local conflict policy is cancel", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-conflict-cancel-"));
    const send = vi.fn().mockResolvedValueOnce({ ContentLength: 5 });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    try {
      await writeFile(join(root, "file.txt"), "local");

      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "cancel",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "file.txt"), "utf8")).toBe("local");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "canceled",
          message: "Canceled because the local file already exists.",
        }),
      );
      expect(queue.reports[0]).toEqual(
        expect.objectContaining({
          status: "canceled",
          summary: expect.stringContaining("1 canceled"),
        }),
      );
      expect(queue.reports[0]?.details[0]).toEqual(
        expect.objectContaining({
          status: "canceled",
          message: "Canceled because the local file already exists.",
        }),
      );
      expect(send).toHaveBeenCalledTimes(1);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("fails overwrite downloads before reading the body when the target is a directory", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-conflict-directory-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
      .mockResolvedValueOnce({ Body: Readable.from(["hello"]) });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    try {
      await mkdir(join(root, "file.txt"));

      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(send).toHaveBeenCalledTimes(1);
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          message: "Local destination already exists and is not a regular file.",
        }),
      );
      expect(queue.reports[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          failed: 1,
        }),
      );
      await expect(stat(join(root, "file.txt.part"))).rejects.toThrow("ENOENT");
      await expect(stat(join(root, "file.txt"))).resolves.toEqual(
        expect.objectContaining({
          isDirectory: expect.any(Function),
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("treats dangling symlink download targets as existing local conflicts", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-conflict-symlink-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
      .mockResolvedValueOnce({ Body: Readable.from(["hello"]) });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    try {
      await symlink("missing-target.txt", join(root, "file.txt"));

      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "ask",
      });

      await waitForReport(queue, report.id);

      expect(send).toHaveBeenCalledTimes(1);
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          message: "Local file already exists and no conflict policy was selected.",
        }),
      );
      const entry = await lstat(join(root, "file.txt"));
      expect(entry.isSymbolicLink()).toBe(true);
      await expect(stat(join(root, "file.txt.part"))).rejects.toThrow("ENOENT");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects existing symlink part files before reading the body", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-part-symlink-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
      .mockResolvedValueOnce({ Body: Readable.from(["hello"]) });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    try {
      await symlink("outside.txt", join(root, "file.txt.part"));

      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(send).toHaveBeenCalledTimes(1);
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          message: "Download part file already exists and is not a regular file.",
        }),
      );
      const partEntry = await lstat(join(root, "file.txt.part"));
      expect(partEntry.isSymbolicLink()).toBe(true);
      await expect(stat(join(root, "outside.txt"))).rejects.toThrow("ENOENT");
      await expect(stat(join(root, "file.txt"))).rejects.toThrow("ENOENT");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("fails closed on local path probe errors before reading the body", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-probe-error-"));
    const longName = "a".repeat(300);
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
      .mockResolvedValueOnce({ Body: Readable.from(["hello"]) });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: [longName],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(send).toHaveBeenCalledTimes(1);
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          message: expect.stringContaining("ENAMETOOLONG"),
        }),
      );
      await expect(stat(join(root, `${longName}.part`))).rejects.toThrow("ENAMETOOLONG");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("renames local conflicts with extension-preserving names", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-conflict-rename-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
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
      await writeFile(join(root, "file.txt"), "local");
      await writeFile(join(root, "file (1).txt"), "existing");

      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "rename",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "file.txt"), "utf8")).toBe("local");
      expect(await readFile(join(root, "file (1).txt"), "utf8")).toBe("existing");
      expect(await readFile(join(root, "file (2).txt"), "utf8")).toBe("hello");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          destination: join(root, "file (2).txt"),
          status: "succeeded",
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("renames extensionless local conflicts without inventing an extension", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-conflict-rename-extensionless-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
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
      await writeFile(join(root, "README"), "local");
      await writeFile(join(root, "README (1)"), "existing");

      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["README"],
        prefixes: [],
        destination: root,
        conflictPolicy: "rename",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "README"), "utf8")).toBe("local");
      expect(await readFile(join(root, "README (1)"), "utf8")).toBe("existing");
      expect(await readFile(join(root, "README (2)"), "utf8")).toBe("hello");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          destination: join(root, "README (2)"),
          status: "succeeded",
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("does not move terminal canceled operation reports back to canceling", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-terminal-cancel-"));
    const send = vi.fn().mockResolvedValueOnce({ ContentLength: 5 });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    try {
      await writeFile(join(root, "file.txt"), "local");

      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "cancel",
      });

      await waitForReport(queue, report.id);
      const terminalReport = queue.reports[0]!;
      const summary = terminalReport.summary;
      expect(terminalReport.status).toBe("canceled");

      queue.cancelOperation(report.id);

      expect(terminalReport.status).toBe("canceled");
      expect(terminalReport.summary).toBe(summary);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("does not move terminal succeeded, failed, or skipped operation reports back to canceling", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-terminal-report-cancel-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
      })
      .mockResolvedValueOnce({
        ContentLength: 5,
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        ContentLength: 5,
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
      const successReport = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["success.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, successReport.id);
      const terminalSuccess = queue.reports.find((item) => item.id === successReport.id)!;
      const successSnapshot = {
        status: terminalSuccess.status,
        summary: terminalSuccess.summary,
        succeeded: terminalSuccess.succeeded,
        failed: terminalSuccess.failed,
        canceled: terminalSuccess.canceled,
      };
      expect(terminalSuccess.status).toBe("succeeded");

      const failedReport = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["broken.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, failedReport.id);
      const terminalFailure = queue.reports.find((item) => item.id === failedReport.id)!;
      const failureSnapshot = {
        status: terminalFailure.status,
        summary: terminalFailure.summary,
        succeeded: terminalFailure.succeeded,
        failed: terminalFailure.failed,
        canceled: terminalFailure.canceled,
      };
      expect(terminalFailure.status).toBe("failed");

      await writeFile(join(root, "skip.txt"), "local");
      const skippedReport = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["skip.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "skip",
      });
      await waitForReport(queue, skippedReport.id);
      const terminalSkipped = queue.reports.find((item) => item.id === skippedReport.id)!;
      const skippedSnapshot = {
        status: terminalSkipped.status,
        summary: terminalSkipped.summary,
        succeeded: terminalSkipped.succeeded,
        failed: terminalSkipped.failed,
        canceled: terminalSkipped.canceled,
      };
      expect(terminalSkipped.status).toBe("skipped");

      queue.cancelOperation(successReport.id);
      queue.cancelOperation(failedReport.id);
      queue.cancelOperation(skippedReport.id);

      expect({
        status: terminalSuccess.status,
        summary: terminalSuccess.summary,
        succeeded: terminalSuccess.succeeded,
        failed: terminalSuccess.failed,
        canceled: terminalSuccess.canceled,
      }).toEqual(successSnapshot);
      expect({
        status: terminalFailure.status,
        summary: terminalFailure.summary,
        succeeded: terminalFailure.succeeded,
        failed: terminalFailure.failed,
        canceled: terminalFailure.canceled,
      }).toEqual(failureSnapshot);
      expect({
        status: terminalSkipped.status,
        summary: terminalSkipped.summary,
        succeeded: terminalSkipped.succeeded,
        failed: terminalSkipped.failed,
        canceled: terminalSkipped.canceled,
      }).toEqual(skippedSnapshot);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("does not rewrite terminal operation summaries from late progress updates", async () => {
    const queue = new OperationQueue(makeAdapter(), makeLogger());
    const report = await queue.startDownload({
      connectionId,
      bucket: "bucket",
      keys: ["file.txt"],
      prefixes: [],
      conflictPolicy: "overwrite",
    });
    await waitForReport(queue, report.id);
    const terminalReport = queue.reports.find((item) => item.id === report.id)!;
    const summary = terminalReport.summary;
    const updatedAt = terminalReport.updatedAt;
    const emissions: OperationReport[] = [];
    queue.onChange(() => {
      const current = queue.reports.find((item) => item.id === report.id);
      if (current) {
        emissions.push(structuredClone(current));
      }
    });

    const updateReportSummary = (
      queue as unknown as {
        updateReportSummary(report: OperationReport, summary: string): void;
      }
    ).updateReportSummary.bind(queue);
    updateReportSummary(
      terminalReport,
      "Late progress update should not replace terminal summary.",
    );

    expect(terminalReport).toEqual(
      expect.objectContaining({
        status: "failed",
        summary,
        updatedAt,
      }),
    );
    expect(emissions).toEqual([]);
  });

  it("does not mutate terminal transfer results when cancel is requested late", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-terminal-transfer-cancel-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
      })
      .mockResolvedValueOnce({
        ContentLength: 5,
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        ContentLength: 5,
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
      await writeFile(join(root, "skip.txt"), "local");

      const successReport = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["success.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, successReport.id);

      const failedReport = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["broken.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, failedReport.id);

      const skippedReport = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["skip.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "skip",
      });
      await waitForReport(queue, skippedReport.id);

      const terminalTransfers = ["success.txt", "broken.txt", "skip.txt"].map((key) => {
        const transfer = queue.transfers.find((item) => item.key === key);
        expect(transfer).toBeDefined();
        return transfer!;
      });
      const snapshots = terminalTransfers.map((transfer) => ({
        id: transfer.id,
        status: transfer.status,
        message: transfer.message,
        completedAt: transfer.completedAt,
        destination: transfer.destination,
        bytesDone: transfer.bytesDone,
      }));
      const sendCallCount = send.mock.calls.length;

      for (const transfer of terminalTransfers) {
        queue.cancelTransfer(transfer.id);
      }

      expect(send).toHaveBeenCalledTimes(sendCallCount);
      expect(await readFile(join(root, "success.txt"), "utf8")).toBe("hello");
      expect(await readFile(join(root, "skip.txt"), "utf8")).toBe("local");
      expect(
        terminalTransfers.map((transfer) => ({
          id: transfer.id,
          status: transfer.status,
          message: transfer.message,
          completedAt: transfer.completedAt,
          destination: transfer.destination,
          bytesDone: transfer.bytesDone,
        })),
      ).toEqual(snapshots);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("retries failed downloads with a Range request from the partial byte count", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-retry-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: failingReadable(),
      })
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["lo"]),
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
      await writeFile(join(root, "file.txt.part"), "hel");

      const retryReport = await queue.retryTransfer(transfer.id);
      await waitForReport(queue, retryReport.id);

      expect(await readFile(join(root, "file.txt"), "utf8")).toBe("hello");
      expect(send.mock.calls[3]?.[0]?.input.Range).toBe("bytes=3-");
      expect(send.mock.calls[3]?.[0]?.input.IfMatch).toBe('"5d41402abc4b2a76b9719d911017c592"');
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          attempts: 2,
          message: "Download complete.",
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("restarts fresh downloads when a stale part file exists without retry identity", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-stale-part-fresh-download-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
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
      await writeFile(join(root, "file.txt.part"), "stale");

      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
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
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("restarts failed download retries when the partial already covers the known length", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-retry-full-part-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"7d793037a0760186574b0282f2f435e7"',
      })
      .mockResolvedValueOnce({
        Body: failingReadable(),
      })
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"7d793037a0760186574b0282f2f435e7"',
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["world"]),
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
      await writeFile(join(root, "file.txt.part"), "hello");

      const retryReport = await queue.retryTransfer(transfer.id);
      await waitForReport(queue, retryReport.id);

      expect(await readFile(join(root, "file.txt"), "utf8")).toBe("world");
      expect(send.mock.calls[3]?.[0]?.input.Range).toBeUndefined();
      expect(send.mock.calls[3]?.[0]?.input.IfMatch).toBeUndefined();
      await expect(stat(join(root, "file.txt.part"))).rejects.toThrow("ENOENT");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          attempts: 2,
          bytesDone: 5,
          message: "Download complete.",
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("restarts failed download retries when the remote object identity changes", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-retry-changed-object-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"old-version"',
      })
      .mockResolvedValueOnce({
        Body: failingReadable(),
      })
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"new-version"',
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["world"]),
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
      await writeFile(join(root, "file.txt.part"), "hel");

      const retryReport = await queue.retryTransfer(transfer.id);
      await waitForReport(queue, retryReport.id);

      expect(await readFile(join(root, "file.txt"), "utf8")).toBe("world");
      expect(send.mock.calls[3]?.[0]?.input.Range).toBeUndefined();
      expect(send.mock.calls[3]?.[0]?.input.IfMatch).toBeUndefined();
      await expect(stat(join(root, "file.txt.part"))).rejects.toThrow("ENOENT");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          attempts: 2,
          bytesDone: 5,
          message: "Download complete.",
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("restarts failed download retries when the guarded content length changes", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-retry-changed-length-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"stable-etag"',
      })
      .mockResolvedValueOnce({
        Body: failingReadable(),
      })
      .mockResolvedValueOnce({
        ContentLength: 6,
        ETag: '"stable-etag"',
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["planet"]),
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
      await writeFile(join(root, "file.txt.part"), "hel");

      const retryReport = await queue.retryTransfer(transfer.id);
      await waitForReport(queue, retryReport.id);

      expect(await readFile(join(root, "file.txt"), "utf8")).toBe("planet");
      expect(send.mock.calls[3]?.[0]?.input.Range).toBeUndefined();
      expect(send.mock.calls[3]?.[0]?.input.IfMatch).toBeUndefined();
      await expect(stat(join(root, "file.txt.part"))).rejects.toThrow("ENOENT");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          attempts: 2,
          bytesDone: 6,
          message: "Download complete.",
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("restarts failed download retries when the remote ETag is unavailable", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-retry-missing-etag-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
      })
      .mockResolvedValueOnce({
        Body: failingReadable(),
      })
      .mockResolvedValueOnce({
        ContentLength: 5,
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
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
      await writeFile(join(root, "file.txt.part"), "hel");

      const retryReport = await queue.retryTransfer(transfer.id);
      await waitForReport(queue, retryReport.id);

      expect(await readFile(join(root, "file.txt"), "utf8")).toBe("hello");
      expect(send.mock.calls[3]?.[0]?.input.Range).toBeUndefined();
      expect(send.mock.calls[3]?.[0]?.input.IfMatch).toBeUndefined();
      await expect(stat(join(root, "file.txt.part"))).rejects.toThrow("ENOENT");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          attempts: 2,
          bytesDone: 5,
          message: "Download complete.",
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("retries renamed local conflicts against the originally resolved target", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-retry-renamed-conflict-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: failingReadable(),
      })
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["lo"]),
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
      await writeFile(join(root, "file.txt"), "local");
      const failedReport = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "rename",
      });
      await waitForReport(queue, failedReport.id);
      const transfer = queue.transfers[0]!;

      expect(transfer).toEqual(
        expect.objectContaining({
          status: "failed",
          destination: join(root, "file (1).txt"),
        }),
      );
      await expect(stat(join(root, "file (1).txt.part"))).resolves.toBeDefined();
      await writeFile(join(root, "file (1).txt.part"), "hel");
      await rm(join(root, "file.txt"));

      const retryReport = await queue.retryTransfer(transfer.id);
      await waitForReport(queue, retryReport.id);

      expect(await readFile(join(root, "file (1).txt"), "utf8")).toBe("hello");
      await expect(stat(join(root, "file.txt"))).rejects.toThrow("ENOENT");
      expect(send.mock.calls[3]?.[0]?.input.Range).toBe("bytes=3-");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          destination: join(root, "file (1).txt"),
          attempts: 2,
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("retries renamed local conflicts with a new target when the previous target is occupied", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-retry-renamed-conflict-occupied-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: failingReadable(),
      })
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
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
      await writeFile(join(root, "file.txt"), "local");
      const failedReport = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "rename",
      });
      await waitForReport(queue, failedReport.id);
      const transfer = queue.transfers[0]!;

      expect(transfer).toEqual(
        expect.objectContaining({
          status: "failed",
          destination: join(root, "file (1).txt"),
        }),
      );
      await writeFile(join(root, "file (1).txt"), "occupied");

      const retryReport = await queue.retryTransfer(transfer.id);
      await waitForReport(queue, retryReport.id);

      expect(await readFile(join(root, "file.txt"), "utf8")).toBe("local");
      expect(await readFile(join(root, "file (1).txt"), "utf8")).toBe("occupied");
      expect(await readFile(join(root, "file (2).txt"), "utf8")).toBe("hello");
      expect(send.mock.calls[3]?.[0]?.input.Range).toBeUndefined();
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          destination: join(root, "file (2).txt"),
          attempts: 2,
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("retries canceled transfers after the local conflict is cleared", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-retry-canceled-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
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
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("cancels queued retries before issuing another provider GET", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-retry-cancel-queued-"));
    const gate = deferred();
    let retryGetCalls = 0;
    let activeBlockingGets = 0;
    const send = vi.fn(
      async (command: { constructor: { name: string }; input?: { Key?: string } }) => {
        if (command.constructor.name === "HeadObjectCommand") {
          return {
            ContentLength: 5,
            ETag: '"5d41402abc4b2a76b9719d911017c592"',
          };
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
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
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
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects retry requests for missing or still-running transfers", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-retry-invalid-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
      .mockResolvedValueOnce({ Body: hangingReadable() });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    try {
      await expect(queue.retryTransfer("missing" as TransferId)).rejects.toThrow(
        "Transfer cannot be retried.",
      );

      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForCondition(() => queue.transfers[0]?.status === "running");

      await expect(queue.retryTransfer(queue.transfers[0]!.id)).rejects.toThrow(
        "Only failed or canceled transfers can be retried.",
      );

      queue.cancelOperation(report.id);
      await waitForReport(queue, report.id);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("deletes canceled download part files", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-cancel-cleanup-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
      .mockResolvedValueOnce({ Body: hangingReadable() });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForCondition(() => (queue.transfers[0]?.bytesDone ?? 0) >= 3);
      const transfer = queue.transfers[0]!;
      queue.cancelTransfer(transfer.id);
      await waitForReport(queue, report.id);

      expect(transfer.status).toBe("canceled");
      await expect(stat(join(root, "file.txt.part"))).rejects.toThrow("ENOENT");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("stops running downloads when provider head requests ignore abort", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-cancel-ignored-head-"));
    const releaseHead = deferred();
    const send = vi.fn(async () => {
      if (send.mock.calls.length === 1) {
        await releaseHead.promise;
        return { ContentLength: 5 };
      }
      return { Body: Readable.from("hello") };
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
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForCondition(() => queue.transfers[0]?.status === "running");
      const transfer = queue.transfers[0]!;
      queue.cancelTransfer(transfer.id);
      releaseHead.resolve();
      await waitForReport(queue, report.id);

      expect(send).toHaveBeenCalledTimes(1);
      expect(transfer.status).toBe("canceled");
      expect(queue.reports[0]).toEqual(
        expect.objectContaining({
          status: "canceled",
          canceled: 1,
          details: [
            expect.objectContaining({
              key: "file.txt",
              status: "canceled",
            }),
          ],
        }),
      );
      await expect(stat(join(root, "file.txt"))).rejects.toThrow("ENOENT");
      await expect(stat(join(root, "file.txt.part"))).rejects.toThrow("ENOENT");
    } finally {
      releaseHead.resolve();
      await rm(root, { recursive: true, force: true });
    }
  });

  it("stops running downloads when provider get requests ignore abort", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-cancel-ignored-get-"));
    const releaseGet = deferred();
    const send = vi.fn(async () => {
      if (send.mock.calls.length === 1) {
        return { ContentLength: 5 };
      }
      await releaseGet.promise;
      return { Body: Readable.from("hello") };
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
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForCondition(() => send.mock.calls.length === 2);
      const transfer = queue.transfers[0]!;
      queue.cancelTransfer(transfer.id);
      releaseGet.resolve();
      await waitForReport(queue, report.id);

      expect(send).toHaveBeenCalledTimes(2);
      expect(transfer.status).toBe("canceled");
      expect(queue.reports[0]).toEqual(
        expect.objectContaining({
          status: "canceled",
          canceled: 1,
          details: [
            expect.objectContaining({
              key: "file.txt",
              status: "canceled",
            }),
          ],
        }),
      );
      await expect(stat(join(root, "file.txt"))).rejects.toThrow("ENOENT");
      await expect(stat(join(root, "file.txt.part"))).rejects.toThrow("ENOENT");
    } finally {
      releaseGet.resolve();
      await rm(root, { recursive: true, force: true });
    }
  });

  it("deletes canceled download part files even when partial registry cleanup fails", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-cancel-registry-cleanup-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
      .mockResolvedValueOnce({ Body: hangingReadable() });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const registry = {
      register: vi.fn(async () => undefined),
      unregister: vi.fn(async () => {
        throw new Error("registry cleanup failed");
      }),
    };
    const queue = new OperationQueue(adapter, makeLogger(), registry);
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForCondition(() => (queue.transfers[0]?.bytesDone ?? 0) >= 3);
      const transfer = queue.transfers[0]!;
      queue.cancelTransfer(transfer.id);
      await waitForReport(queue, report.id);

      expect(transfer.status).toBe("canceled");
      expect(registry.unregister).toHaveBeenCalledWith(join(root, "file.txt.part"));
      await expect(stat(join(root, "file.txt.part"))).rejects.toThrow("ENOENT");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("cleans failed download part files on shutdown", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-shutdown-cleanup-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
      .mockResolvedValueOnce({ Body: failingReadable() });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const registry = {
      register: vi.fn(async (_path: string) => undefined),
      unregister: vi.fn(async () => {
        throw new Error("registry cleanup failed");
      }),
    };
    const logger = makeLogger();
    const queue = new OperationQueue(adapter, logger, registry);
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, report.id);

      expect(queue.transfers[0]?.status).toBe("failed");
      await expect(stat(join(root, "file.txt.part"))).resolves.toBeDefined();

      expect(await queue.cleanupIncompletePartFiles()).toBe(1);

      await expect(stat(join(root, "file.txt.part"))).rejects.toThrow("ENOENT");
      expect(registry.unregister).toHaveBeenCalledWith(join(root, "file.txt.part"));
      expect(logger.warn).not.toHaveBeenCalled();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("unregisters stale missing part paths without counting them as removed", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-shutdown-missing-part-"));
    const registry = makePartialRegistry();
    vi.mocked(registry.unregister).mockRejectedValueOnce(new Error("registry cleanup failed"));
    const logger = makeLogger();
    const queue = new OperationQueue(makeAdapter(), logger, registry);
    try {
      const finalPath = join(root, "missing.txt");
      queue.transfers.push({
        id: "transfer_missing_part" as TransferId,
        operationId: "operation_missing_part" as OperationId,
        kind: "download",
        status: "failed",
        connectionId,
        bucket: "bucket",
        key: "missing.txt",
        destination: finalPath,
        bytesDone: 0,
        attempts: 1,
        message: "Failed.",
      });

      expect(await queue.cleanupIncompletePartFiles()).toBe(0);

      expect(registry.unregister).toHaveBeenCalledWith(`${finalPath}.part`);
      expect(logger.warn).not.toHaveBeenCalled();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("continues shutdown partial cleanup when one path cannot be removed", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-shutdown-cleanup-isolated-"));
    const logger = makeLogger();
    vi.mocked(logger.warn).mockRejectedValueOnce(new Error("log write failed"));
    const registry = makePartialRegistry();
    const queue = new OperationQueue(makeAdapter(), logger, registry);
    try {
      const blockedFinal = join(root, "blocked.txt");
      const removableFinal = join(root, "removable.txt");
      await mkdir(`${blockedFinal}.part`);
      await writeFile(`${removableFinal}.part`, "partial");
      queue.transfers.push(
        {
          id: "transfer_blocked" as TransferId,
          operationId: "operation_blocked" as OperationId,
          kind: "download",
          status: "failed",
          connectionId,
          bucket: "bucket",
          key: "blocked.txt",
          destination: blockedFinal,
          bytesDone: 0,
          attempts: 1,
          message: "Failed.",
        },
        {
          id: "transfer_removable" as TransferId,
          operationId: "operation_blocked" as OperationId,
          kind: "download",
          status: "failed",
          connectionId,
          bucket: "bucket",
          key: "removable.txt",
          destination: removableFinal,
          bytesDone: 0,
          attempts: 1,
          message: "Failed.",
        },
      );

      expect(await queue.cleanupIncompletePartFiles()).toBe(1);

      await expect(stat(`${blockedFinal}.part`)).resolves.toBeDefined();
      await expect(stat(`${removableFinal}.part`)).rejects.toThrow("ENOENT");
      expect(registry.unregister).toHaveBeenCalledWith(`${removableFinal}.part`);
      expect(registry.unregister).not.toHaveBeenCalledWith(`${blockedFinal}.part`);
      expect(logger.warn).toHaveBeenCalledWith(
        "Failed to clean incomplete download part file",
        expect.objectContaining({ path: `${blockedFinal}.part` }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("cleans active running download part files on shutdown", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-shutdown-active-cleanup-"));
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
      .mockResolvedValueOnce({ Body: hangingReadable() });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const registry = makePartialRegistry();
    const queue = new OperationQueue(adapter, makeLogger(), registry);
    try {
      await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForCondition(() => (queue.transfers[0]?.bytesDone ?? 0) >= 3);
      await expect(stat(join(root, "file.txt.part"))).resolves.toBeDefined();

      await queue.shutdown();

      await expect(stat(join(root, "file.txt.part"))).rejects.toThrow("ENOENT");
      expect(registry.unregister).toHaveBeenCalledWith(join(root, "file.txt.part"));
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("cancels queued downloads before they start", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-cancel-queued-"));
    const gate = deferred();
    const send = vi.fn(async (command: { input?: { Key?: string } }) => {
      if (command.constructor.name === "GetObjectCommand") {
        await gate.promise;
        return { Body: Readable.from(["hello"]) };
      }
      return { ContentLength: 5 };
    });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    const keys = Array.from(
      { length: connectionConcurrency() + 1 },
      (_item, index) => `file-${index}.txt`,
    );
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys,
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForCondition(() => queue.transfers.some((item) => item.status === "queued"));
      const queued = queue.transfers.find((item) => item.status === "queued")!;
      queue.cancelTransfer(queued.id);
      const canceledSnapshot = {
        status: queued.status,
        message: queued.message,
        completedAt: queued.completedAt,
      };
      expect(canceledSnapshot.completedAt).toBeDefined();
      await new Promise((resolve) => setTimeout(resolve, 5));
      gate.resolve();
      await waitForReport(queue, report.id);

      expect({
        status: queued.status,
        message: queued.message,
        completedAt: queued.completedAt,
      }).toEqual(canceledSnapshot);
      expect(queue.reports[0]).toEqual(
        expect.objectContaining({
          status: "canceled",
        }),
      );
      expect(send.mock.calls.some(([command]) => command.input?.Key === queued.key)).toBe(false);
    } finally {
      gate.resolve();
      await rm(root, { recursive: true, force: true });
    }
  });

  it("cancels queued downloads through operation cancellation before provider reads", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-cancel-operation-queued-"));
    const gate = deferred();
    const send = vi.fn(
      async (command: { constructor: { name: string }; input?: { Key?: string } }) => {
        if (command.constructor.name === "GetObjectCommand") {
          await gate.promise;
          return { Body: Readable.from(["hello"]) };
        }
        return { ContentLength: 5 };
      },
    );
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    const keys = Array.from(
      { length: connectionConcurrency() + 1 },
      (_item, index) => `operation-file-${index}.txt`,
    );
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys,
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForCondition(() => queue.transfers.some((item) => item.status === "queued"));
      const queued = queue.transfers.find((item) => item.status === "queued")!;
      queue.cancelOperation(report.id);
      gate.resolve();
      await waitForReport(queue, report.id);

      expect(queued.status).toBe("canceled");
      expect(send.mock.calls.some(([command]) => command.input?.Key === queued.key)).toBe(false);
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "canceled",
          canceled: expect.any(Number),
        }),
      );
      expect(queue.reports.find((item) => item.id === report.id)?.details).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            key: queued.key,
            status: "canceled",
            message: "Canceled before download started.",
          }),
        ]),
      );
    } finally {
      gate.resolve();
      await rm(root, { recursive: true, force: true });
    }
  });

  it("cancels direct downloads from running notification before queueing keys", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-cancel-running-direct-"));
    const adapter = makeAdapter({
      bundle: vi.fn(async () => {
        throw new Error("provider bundle should not start after cancellation");
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    let canceled = false;
    queue.onChange(() => {
      const report = queue.reports.find((item) => item.kind === "download");
      if (!canceled && report?.status === "running") {
        canceled = true;
        queue.cancelOperation(report.id);
      }
    });
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["first.txt", "second.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, report.id);

      expect(adapter.bundle).not.toHaveBeenCalled();
      expect(queue.transfers).toEqual([]);
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "canceled",
          succeeded: 0,
          failed: 0,
          canceled: 0,
          details: [],
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("skips recursive download prefix listing after direct key cancellation", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-cancel-before-prefix-"));
    const adapter = makeAdapter({
      bundle: vi.fn(async () => {
        throw new Error("provider bundle should not start after cancellation");
      }),
      listObjectsRecursive: vi.fn(() => {
        throw new Error("prefix listing should not start after cancellation");
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    let canceled = false;
    queue.onChange(() => {
      const report = queue.reports.find((item) => item.kind === "download");
      if (!canceled && report?.status === "running" && queue.transfers.length === 1) {
        canceled = true;
        queue.cancelOperation(report.id);
      }
    });
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["direct.txt"],
        prefixes: ["prefix/"],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, report.id);

      expect(adapter.bundle).not.toHaveBeenCalled();
      expect(adapter.listObjectsRecursive).not.toHaveBeenCalled();
      expect(queue.transfers).toEqual([
        expect.objectContaining({
          key: "direct.txt",
          status: "canceled",
          message: "Canceled before download started.",
        }),
      ]);
      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "canceled",
          succeeded: 0,
          failed: 0,
          canceled: 1,
          details: [
            expect.objectContaining({
              key: "direct.txt",
              status: "canceled",
              message: "Canceled before download started.",
            }),
          ],
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("keeps download pools isolated per connection", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-connection-pool-"));
    const primaryConnectionId = connectionId;
    const secondaryConnectionId = "conn-secondary" as ConnectionId;
    const primaryGate = deferred();
    let activePrimaryGets = 0;
    let primaryGateReleased = false;
    let secondaryGetStarted = false;
    const sendForConnection = (id: ConnectionId) =>
      vi.fn(async (command: { constructor: { name: string } }) => {
        if (command.constructor.name !== "GetObjectCommand") {
          return { ContentLength: 5 };
        }
        if (id === primaryConnectionId) {
          activePrimaryGets += 1;
          await primaryGate.promise;
        } else {
          secondaryGetStarted = true;
        }
        return { Body: Readable.from(["hello"]) };
      });
    const adapter = makeAdapter({
      bundle: vi.fn(async (id: ConnectionId) => ({
        client: { send: sendForConnection(id) },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    const primaryKeys = Array.from(
      { length: connectionConcurrency() },
      (_item, index) => `primary-${index}.txt`,
    );
    try {
      const primaryReport = await queue.startDownload({
        connectionId: primaryConnectionId,
        bucket: "bucket",
        keys: primaryKeys,
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForCondition(() => activePrimaryGets === connectionConcurrency());

      const secondaryReport = await queue.startDownload({
        connectionId: secondaryConnectionId,
        bucket: "bucket",
        keys: ["secondary.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForCondition(() => secondaryGetStarted);
      expect(primaryGateReleased).toBe(false);
      await waitForReport(queue, secondaryReport.id);
      expect(queue.reports.find((report) => report.id === secondaryReport.id)?.status).toBe(
        "succeeded",
      );

      primaryGateReleased = true;
      primaryGate.resolve();
      await waitForReport(queue, primaryReport.id);
    } finally {
      primaryGateReleased = true;
      primaryGate.resolve();
      await rm(root, { recursive: true, force: true });
    }
  });

  it("stops recursive prefix downloads when the operation is canceled", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-cancel-prefix-"));
    const continueListing = deferred();
    const send = vi.fn(async (command: { input?: { Key?: string } }) => {
      if (command.constructor.name === "GetObjectCommand") {
        return { Body: Readable.from(["hello"]) };
      }
      return { ContentLength: 5 };
    });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
      listObjectsRecursive: vi.fn(async function* () {
        yield { key: "prefix/a.txt" };
        await continueListing.promise;
        yield { key: "prefix/b.txt" };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: [],
        prefixes: ["prefix/"],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForCondition(() => queue.transfers.length === 1);
      queue.cancelOperation(report.id);
      continueListing.resolve();
      await waitForReport(queue, report.id);

      expect(queue.reports[0]).toEqual(
        expect.objectContaining({
          status: "canceled",
        }),
      );
      expect(queue.transfers).toHaveLength(1);
      expect(send.mock.calls.some(([command]) => command.input?.Key === "prefix/b.txt")).toBe(
        false,
      );
    } finally {
      continueListing.resolve();
      await rm(root, { recursive: true, force: true });
    }
  });

  it("reports recursive listing abort errors as canceled after operation cancellation", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-cancel-prefix-listing-abort-"));
    const continueListing = deferred();
    const warn = vi.fn(async () => undefined);
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(
        () =>
          ({
            [Symbol.asyncIterator]() {
              return this;
            },
            async next() {
              await continueListing.promise;
              throw new Error("provider observed abort");
            },
          }) as AsyncIterableIterator<{ key: string }>,
      ) as unknown as S3Adapter["listObjectsRecursive"],
    });
    const queue = new OperationQueue(adapter, { warn } as unknown as Logger);
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: [],
        prefixes: ["prefix/"],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForCondition(() => queue.reports[0]?.status === "running");
      queue.cancelOperation(report.id);
      continueListing.resolve();
      await waitForReport(queue, report.id);

      expect(queue.reports.find((item) => item.id === report.id)).toEqual(
        expect.objectContaining({
          status: "canceled",
          failed: 0,
          canceled: 0,
          summary: "download canceled: 0 succeeded, 0 failed, 0 canceled, 0 skipped.",
        }),
      );
      expect(warn).not.toHaveBeenCalled();
      expect(queue.transfers).toHaveLength(0);
    } finally {
      continueListing.resolve();
      await rm(root, { recursive: true, force: true });
    }
  });
});

function failingReadable(): Readable {
  let step = 0;
  const stream = new Readable({
    read() {
      if (step === 0) {
        step = 1;
        this.push(Buffer.from("hel"));
        return;
      }
      if (step === 1) {
        step = 2;
        this.destroy(new Error("network drop"));
      }
    },
  });
  return stream;
}

function hangingReadable(): Readable {
  let emitted = false;
  return new Readable({
    read() {
      if (emitted) {
        return;
      }
      emitted = true;
      this.push(Buffer.from("hel"));
    },
  });
}

function drainReadable(stream: Readable): Promise<void> {
  return new Promise((resolve, reject) => {
    stream.on("data", () => undefined);
    stream.on("end", resolve);
    stream.on("error", reject);
  });
}

function makeAdapter(overrides: Partial<S3Adapter> = {}): S3Adapter {
  return {
    listObjectsRecursive: vi.fn(async function* () {}),
    headObject: vi.fn(async () => {
      throw {
        name: "NoSuchKey",
        message: "missing",
        $metadata: { httpStatusCode: 404 },
      };
    }),
    deleteObjects: vi.fn(async () => undefined),
    copyObject: vi.fn(async () => undefined),
    putObject: vi.fn(async () => undefined),
    putTags: vi.fn(async () => undefined),
    rewriteMetadata: vi.fn(async () => undefined),
    ...overrides,
  } as unknown as S3Adapter;
}

function makeLogger(): Logger {
  return {
    warn: vi.fn(),
  } as unknown as Logger;
}

function makePartialRegistry(): {
  register: (path: string) => Promise<void>;
  unregister: (path: string) => Promise<void>;
} {
  return {
    register: vi.fn(async (_path: string) => undefined),
    unregister: vi.fn(async (_path: string) => undefined),
  };
}

function hasTerminalReport(queue: OperationQueue, id: string): boolean {
  const report = queue.reports.find((item) => item.id === id);
  return Boolean(report && ["succeeded", "failed", "canceled", "skipped"].includes(report.status));
}

async function waitForReport(queue: OperationQueue, id: string, timeoutMs = 5_000): Promise<void> {
  if (hasTerminalReport(queue, id)) {
    return;
  }
  await new Promise<void>((resolve, reject) => {
    let settled = false;
    let unsubscribe: () => void = () => undefined;
    let timeout: ReturnType<typeof setTimeout>;
    const finish = (error?: Error) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timeout);
      unsubscribe();
      if (error) {
        reject(error);
      } else {
        resolve();
      }
    };
    timeout = setTimeout(() => {
      finish(new Error("Operation report did not finish."));
    }, timeoutMs);
    unsubscribe = queue.onChange(() => {
      if (hasTerminalReport(queue, id)) {
        finish();
      }
    });
    if (hasTerminalReport(queue, id)) {
      finish();
    }
  });
}

async function waitForCondition(fn: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (fn()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  throw new Error("Condition was not met.");
}

async function nextTick(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function deferred(): { promise: Promise<void>; resolve(): void } {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((next) => {
    resolve = next;
  });
  return { promise, resolve };
}
