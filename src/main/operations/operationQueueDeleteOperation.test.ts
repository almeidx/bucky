/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { OperationQueue } from "./operationQueue.js";
import {
  connectionId,
  deferred,
  makeAdapter,
  makeLogger,
  waitForCondition,
  waitForReport,
} from "./operationQueueDeleteTestHarness.js";

describe("operationQueue delete operation", () => {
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
});
