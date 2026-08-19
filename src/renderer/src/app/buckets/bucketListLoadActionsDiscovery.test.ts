import { describe, expect, it, vi } from "vitest";
import {
  bucket,
  connectionId,
  createHarness,
  type ListBuckets,
} from "./bucketListLoadActionsTestHelpers.js";

describe("bucketListLoadActions discovery", () => {
  it("loads buckets with loading and success notice transitions", async () => {
    const nextBuckets = [bucket("example-backups"), bucket("logs")];
    const harness = createHarness({
      listBuckets: vi.fn<ListBuckets>(async () => nextBuckets),
    });

    await harness.actions.loadBuckets(connectionId);

    expect(harness.listBuckets).toHaveBeenCalledWith(connectionId);
    expect(harness.buckets).toBe(nextBuckets);
    expect(harness.notice).toBeUndefined();
    expect(harness.noticeUpdates).toEqual([
      { kind: "loading", message: "Loading buckets." },
      undefined,
    ]);
  });

  it("clears discovered buckets after ordinary discovery failures", async () => {
    const harness = createHarness({
      buckets: [bucket("existing")],
      listBuckets: vi.fn<ListBuckets>(async () => {
        throw new Error("ListBuckets is disabled.");
      }),
    });

    await harness.actions.loadBuckets(connectionId);

    expect(harness.buckets).toEqual([]);
    expect(harness.notice).toEqual({
      kind: "error",
      message: "ListBuckets is disabled.",
      title: "Bucket discovery failed",
    });
  });

  it("preserves discovered buckets after refresh failures", async () => {
    const existing = [bucket("existing")];
    const harness = createHarness({
      buckets: existing,
      listBuckets: vi.fn<ListBuckets>(async () => {
        throw new Error("Bucket discovery denied.");
      }),
    });

    await harness.actions.loadBuckets(connectionId, { preserveOnError: true });

    expect(harness.buckets).toBe(existing);
    expect(harness.notice).toEqual({
      kind: "error",
      message: "Bucket discovery denied.",
      title: "Bucket refresh failed",
    });
    expect(harness.noticeUpdates[0]).toEqual({
      kind: "loading",
      message: "Refreshing buckets.",
      refreshing: true,
    });
  });
});
