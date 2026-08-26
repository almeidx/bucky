import { describe, expect, it, vi } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import {
  deleteBatchDetails,
  successfulDeleteOutcomes,
  type DeleteBatchHost,
} from "./operationQueueDeleteBatch.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

const connectionId = "conn" as ConnectionId;

describe("operation queue delete batch", () => {
  it("creates successful fallback outcomes for providers that omit delete details", () => {
    expect(successfulDeleteOutcomes(["a.txt", "b.txt"])).toEqual([
      { key: "a.txt", status: "succeeded", message: "Delete request completed." },
      { key: "b.txt", status: "succeeded", message: "Delete request completed." },
    ]);
  });

  it("maps provider outcomes into operation details", async () => {
    const host = makeHost({
      deleteObjects: vi.fn<S3Adapter["deleteObjects"]>(async () => [
        { key: "a.txt", status: "succeeded", message: "Delete request completed." },
        { key: "b.txt", status: "failed", message: "Access denied." },
      ]) as S3Adapter["deleteObjects"],
    });

    await expect(deleteBatchDetails(host, makeOptions(["a.txt", "b.txt"]))).resolves.toEqual([
      { key: "a.txt", status: "succeeded", message: "Delete request completed." },
      { key: "b.txt", status: "failed", message: "Access denied.", error: undefined },
    ]);
    expect(host.runLimitedCalls).toEqual([connectionId]);
    expect(host.adapter.deleteObjects).toHaveBeenCalledWith(
      connectionId,
      "bucket",
      ["a.txt", "b.txt"],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
  });

  it("falls back to successful details when providers omit outcome details", async () => {
    const host = makeHost({
      deleteObjects: vi.fn<() => Promise<undefined>>(
        async () => undefined,
      ) as unknown as S3Adapter["deleteObjects"],
    });

    await expect(deleteBatchDetails(host, makeOptions(["a.txt"]))).resolves.toEqual([
      { key: "a.txt", status: "succeeded", message: "Delete request completed.", error: undefined },
    ]);
  });

  it("maps rejected batches to failed or canceled details", async () => {
    const failedHost = makeHost({
      deleteObjects: vi.fn<S3Adapter["deleteObjects"]>(async () => {
        throw new Error("provider denied");
      }) as S3Adapter["deleteObjects"],
    });
    await expect(deleteBatchDetails(failedHost, makeOptions(["blocked.txt"]))).resolves.toEqual([
      expect.objectContaining({
        key: "blocked.txt",
        status: "failed",
        message: "provider denied",
      }),
    ]);

    const controller = new AbortController();
    controller.abort();
    const canceledHost = makeHost({
      deleteObjects: vi.fn<S3Adapter["deleteObjects"]>(async () => {
        throw new Error("request canceled");
      }) as S3Adapter["deleteObjects"],
    });
    await expect(
      deleteBatchDetails(canceledHost, makeOptions(["blocked.txt"], controller.signal)),
    ).resolves.toEqual([
      {
        key: "blocked.txt",
        status: "canceled",
        message: "Canceled before delete batch finished.",
      },
    ]);
  });
});

interface DeleteBatchTestHost extends DeleteBatchHost {
  runLimitedCalls: ConnectionId[];
}

function makeHost(adapterOverrides: Partial<S3Adapter> = {}): DeleteBatchTestHost {
  const runLimitedCalls: ConnectionId[] = [];
  return {
    runLimited: async (callConnectionId, fn) => {
      runLimitedCalls.push(callConnectionId);
      return fn();
    },
    runLimitedCalls,
    adapter: {
      deleteObjects: vi.fn<S3Adapter["deleteObjects"]>(async (_connectionId, _bucket, keys) =>
        successfulDeleteOutcomes(keys),
      ) as S3Adapter["deleteObjects"],
      ...adapterOverrides,
    },
  };
}

function makeOptions(batch: string[], signal = new AbortController().signal) {
  return {
    batch,
    bucket: "bucket",
    connectionId,
    signal,
  };
}
