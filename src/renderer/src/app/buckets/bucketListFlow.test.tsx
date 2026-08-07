/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import { chooseSidebarBucketAction } from "../../components/chrome/sidebarBucketActionsTestHelpers.js";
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
    expect(document.querySelectorAll('[data-slot="sidebar-menu-skeleton"]')).toHaveLength(3);

    bucketList.resolve([
      { name: "example-backups", status: "verified" as const, manuallyPinned: false },
    ]);

    await waitFor(() => expect(screen.queryByText("Loading buckets.")).not.toBeInTheDocument());
    expect(document.querySelector('[data-slot="sidebar-menu-skeleton"]')).not.toBeInTheDocument();
    expect(await screen.findByLabelText("Open bucket example-backups")).toBeInTheDocument();
  });

  it("keeps existing bucket rows visible without skeletons during refresh", async () => {
    const refreshedBuckets = deferred<BucketListResult>();
    const listBuckets = vi
      .fn()
      .mockResolvedValueOnce([
        { name: "example-backups", status: "verified" as const, manuallyPinned: false },
      ])
      .mockImplementationOnce(() => refreshedBuckets.promise);
    await renderWithMockApi({ api: { listBuckets } });
    const user = userEvent.setup();

    expect(await screen.findByLabelText("Open bucket example-backups")).toBeInTheDocument();
    await chooseSidebarBucketAction(user, "Refresh buckets");

    expect(await screen.findByText("Loading buckets.")).toHaveClass("shimmer");
    expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();
    expect(document.querySelector('[data-slot="sidebar-menu-skeleton"]')).not.toBeInTheDocument();

    refreshedBuckets.resolve([
      { name: "logs", status: "verified" as const, manuallyPinned: false },
    ]);

    await waitFor(() => expect(screen.queryByText("Loading buckets.")).not.toBeInTheDocument());
    expect(await screen.findByLabelText("Open bucket logs")).toBeInTheDocument();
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
