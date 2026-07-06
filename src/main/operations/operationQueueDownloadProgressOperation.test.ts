/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { OperationQueue } from "./operationQueue.js";
import {
  connectionId,
  deferred,
  hangingReadable,
  makeAdapter,
  makeLogger,
  makePartialRegistry,
  waitForCondition,
  waitForReport,
} from "./operationQueueDownloadTestHarness.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

describe("operationQueue download progress operation", () => {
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
});
