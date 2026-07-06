/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import {
  deferred,
  installAppTestHooks,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

type BucketListResult = Awaited<ReturnType<BuckyApi["listBuckets"]>>;

describe("bucket list flow", () => {
  installAppTestHooks();

  it("shows visible bucket discovery loading state", async () => {
    const bucketList = deferred<BucketListResult>();
    const listBuckets = vi.fn(() => bucketList.promise);
    await renderWithMockApi({ api: { listBuckets } });

    expect(await screen.findByText("Loading buckets.")).toBeInTheDocument();

    bucketList.resolve([
      { name: "example-backups", status: "verified" as const, manuallyPinned: false },
    ]);

    await waitFor(() => expect(screen.queryByText("Loading buckets.")).not.toBeInTheDocument());
    expect(await screen.findByLabelText("Open bucket example-backups")).toBeInTheDocument();
  });

  it("does not update the bucket list store after unmounting during bucket discovery", async () => {
    const bucketList = deferred<BucketListResult>();
    const listBuckets = vi.fn(() => bucketList.promise);
    await renderWithMockApi({ api: { listBuckets } });
    const { bucketListStore } = await import("../../state/bucketListStore.js");

    expect(await screen.findByText("Loading buckets.")).toBeInTheDocument();
    expect(bucketListStore.state.bucketListNotice?.kind).toBe("loading");

    cleanup();
    expect(bucketListStore.state).toEqual({ buckets: [] });

    await act(async () => {
      bucketList.resolve([{ manuallyPinned: false, name: "late-bucket", status: "verified" }]);
      await bucketList.promise;
      await nextTick();
    });

    expect(bucketListStore.state).toEqual({ buckets: [] });
  });
});
