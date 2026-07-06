import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { OperationQueue } from "./operationQueue.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import {
  drainReadable,
  makeAdapter,
  makeLogger,
  waitForReport,
} from "./operationQueueUploadTestHarness.js";

const connectionId = "conn" as ConnectionId;

describe("operationQueue upload operation", () => {
  it("uploads selected files and directory trees under the requested prefix", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-upload-queue-"));
    const filePath = join(root, "README.md");
    const directoryPath = join(root, "site");
    try {
      await mkdir(join(directoryPath, "assets"), { recursive: true });
      await writeFile(filePath, "hello");
      await writeFile(join(directoryPath, "index.html"), "<h1>Home</h1>");
      await writeFile(join(directoryPath, "assets", "app.css"), "body{}");
      const putObject = vi.fn<S3Adapter["putObject"]>(async (input) => {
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
      const putObject = vi.fn<S3Adapter["putObject"]>(async (input) => {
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
});
