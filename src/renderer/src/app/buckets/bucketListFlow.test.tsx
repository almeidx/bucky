/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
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
    expect(screen.queryByLabelText("Bucket count: 0")).not.toBeInTheDocument();
    expect(document.querySelectorAll('[data-slot="sidebar-menu-skeleton"]')).toHaveLength(3);

    bucketList.resolve([
      { name: "example-backups", status: "verified" as const, manuallyPinned: false },
    ]);

    await waitFor(() => expect(screen.queryByText("Loading buckets.")).not.toBeInTheDocument());
    expect(document.querySelector('[data-slot="sidebar-menu-skeleton"]')).not.toBeInTheDocument();
    expect(await screen.findByLabelText("Open bucket example-backups")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Buckets" })).toBeInTheDocument();
    expect(screen.getByLabelText("Bucket count: 1")).toHaveAttribute("role", "status");
  });

  it("shows an actionable empty state after settled discovery", async () => {
    const refreshedBuckets = deferred<BucketListResult>();
    const listBuckets = vi
      .fn()
      .mockResolvedValueOnce([])
      .mockImplementationOnce(() => refreshedBuckets.promise);
    await renderWithMockApi({
      state: { bucket: undefined, loaded: false },
      api: { listBuckets },
    });
    const user = userEvent.setup();

    expect(await screen.findByText("No buckets found")).toBeInTheDocument();
    expect(
      screen.getByText("If ListBuckets is unavailable, add a bucket by name."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Bucket count: 0")).toHaveAttribute("role", "status");
    expect(screen.queryByRole("list", { name: "Buckets" })).not.toBeInTheDocument();

    const emptyState = screen
      .getByText("No buckets found")
      .closest<HTMLElement>('[data-slot="empty"]');
    expect(emptyState).not.toBeNull();
    await user.click(within(emptyState!).getByRole("button", { name: "Refresh" }));
    expect(await screen.findByText(/Refreshing buckets/u)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bucket actions" })).toHaveFocus();

    refreshedBuckets.resolve([]);
    await waitFor(() => expect(screen.getByText("No buckets found")).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: "Add manual bucket" }));
    expect(await screen.findByRole("dialog", { name: "Manual Bucket" })).toBeInTheDocument();
    expect(screen.getByLabelText("Bucket name")).toHaveFocus();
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

    expect(
      await screen.findByText("Refreshing buckets; current results remain available."),
    ).not.toHaveClass("shimmer");
    expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();
    expect(document.querySelector('[data-slot="sidebar-menu-skeleton"]')).not.toBeInTheDocument();

    screen.getByLabelText("Open bucket example-backups").focus();
    expect(screen.getByLabelText("Open bucket example-backups")).toHaveFocus();

    refreshedBuckets.resolve([
      { name: "logs", status: "verified" as const, manuallyPinned: false },
    ]);

    await waitFor(() =>
      expect(
        screen.queryByText("Refreshing buckets; current results remain available."),
      ).not.toBeInTheDocument(),
    );
    expect(await screen.findByLabelText("Open bucket logs")).toHaveFocus();
  });

  it("moves focus into the empty state when refresh removes the focused bucket", async () => {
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
    screen.getByLabelText("Open bucket example-backups").focus();

    refreshedBuckets.resolve([]);

    await waitFor(() => expect(screen.getByText("No buckets found")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Add manual bucket" })).toHaveFocus();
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
