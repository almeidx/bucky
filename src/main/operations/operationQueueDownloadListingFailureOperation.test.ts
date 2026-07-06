/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import type { Logger } from "../logging/logger.js";
import { OperationQueue } from "./operationQueue.js";
import {
  connectionId,
  deferred,
  makeAdapter,
  waitForCondition,
  waitForReport,
} from "./operationQueueDownloadTestHarness.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

describe("operationQueue download listing failure operation", () => {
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
});
