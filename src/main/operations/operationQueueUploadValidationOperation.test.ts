/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { OperationQueue } from "./operationQueue.js";
import { makeAdapter, makeLogger, waitForReport } from "./operationQueueUploadTestHarness.js";

const connectionId = "conn" as ConnectionId;

describe("operationQueue upload validation operation", () => {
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

  it("rejects malformed upload requests before reports or provider calls", async () => {
    const adapter = makeAdapter();
    const queue = new OperationQueue(adapter, makeLogger());

    await expect(queue.startUpload(undefined)).rejects.toThrow("Upload input must be an object");

    expect(queue.reports).toHaveLength(0);
    expect(adapter.headObject).not.toHaveBeenCalled();
    expect(adapter.putObject).not.toHaveBeenCalled();
  });
});
