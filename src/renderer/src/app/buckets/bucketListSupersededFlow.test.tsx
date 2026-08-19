/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import { chooseSidebarBucketAction } from "../../components/chrome/sidebarBucketActionsTestHelpers.js";
import { deferred, installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";

type BucketListResult = Awaited<ReturnType<BuckyApi["listBuckets"]>>;

describe("bucket list superseded flow", () => {
  installAppTestHooks();

  it("ignores superseded bucket discovery results after a later refresh starts", async () => {
    const startupBuckets = deferred<BucketListResult>();
    const refreshBuckets = deferred<BucketListResult>();
    const listBuckets = vi
      .fn()
      .mockImplementationOnce(() => startupBuckets.promise)
      .mockImplementationOnce(() => refreshBuckets.promise);
    await renderWithMockApi({ api: { listBuckets } });
    const user = userEvent.setup();

    expect(await screen.findByText("Loading buckets.")).toBeInTheDocument();
    await chooseSidebarBucketAction(user, "Refresh buckets");
    await waitFor(() => expect(listBuckets).toHaveBeenCalledTimes(2));

    await act(async () => {
      startupBuckets.resolve([
        { name: "stale-startup", status: "verified" as const, manuallyPinned: false },
      ]);
      await startupBuckets.promise;
    });

    expect(screen.queryByLabelText("Open bucket stale-startup")).not.toBeInTheDocument();
    expect(screen.getByText("Refreshing buckets.")).toBeInTheDocument();

    await act(async () => {
      refreshBuckets.resolve([
        { name: "fresh-refresh", status: "verified" as const, manuallyPinned: false },
      ]);
      await refreshBuckets.promise;
    });

    await waitFor(() => expect(screen.queryByText("Refreshing buckets.")).not.toBeInTheDocument());
    expect(screen.queryByLabelText("Open bucket stale-startup")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Open bucket fresh-refresh")).toBeInTheDocument();
  });

  it("ignores superseded bucket discovery failures after a later refresh starts", async () => {
    const startupBuckets = deferred<BucketListResult>();
    const refreshBuckets = deferred<BucketListResult>();
    const listBuckets = vi
      .fn()
      .mockImplementationOnce(() => startupBuckets.promise)
      .mockImplementationOnce(() => refreshBuckets.promise);
    await renderWithMockApi({ api: { listBuckets } });
    const user = userEvent.setup();

    expect(await screen.findByText("Loading buckets.")).toBeInTheDocument();
    await chooseSidebarBucketAction(user, "Refresh buckets");
    await waitFor(() => expect(listBuckets).toHaveBeenCalledTimes(2));

    await act(async () => {
      startupBuckets.reject(new Error("Stale bucket discovery failed."));
      await startupBuckets.promise.catch(() => undefined);
    });

    expect(screen.queryByText("Stale bucket discovery failed.")).not.toBeInTheDocument();
    expect(screen.queryByText("Bucket discovery failed")).not.toBeInTheDocument();
    expect(screen.getByText("Refreshing buckets.")).toBeInTheDocument();

    await act(async () => {
      refreshBuckets.resolve([
        { name: "fresh-refresh", status: "verified" as const, manuallyPinned: false },
      ]);
      await refreshBuckets.promise;
    });

    await waitFor(() => expect(screen.queryByText("Refreshing buckets.")).not.toBeInTheDocument());
    expect(screen.queryByText("Stale bucket discovery failed.")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Open bucket fresh-refresh")).toBeInTheDocument();
  });

  it("ignores superseded connection-shell bucket discovery failures", async () => {
    const startupBuckets = deferred<BucketListResult>();
    const refreshBuckets = deferred<BucketListResult>();
    const listBuckets = vi
      .fn()
      .mockImplementationOnce(() => startupBuckets.promise)
      .mockImplementationOnce(() => refreshBuckets.promise);
    await renderWithMockApi({
      state: {
        bucket: undefined,
        loaded: false,
      },
      api: { listBuckets },
    });
    const user = userEvent.setup();

    expect(await screen.findByText("Loading buckets.")).toBeInTheDocument();
    await chooseSidebarBucketAction(user, "Refresh buckets");
    await waitFor(() => expect(listBuckets).toHaveBeenCalledTimes(2));

    await act(async () => {
      startupBuckets.reject(new Error("Stale connection-shell discovery failed."));
      await startupBuckets.promise.catch(() => undefined);
    });

    expect(screen.queryByText("Stale connection-shell discovery failed.")).not.toBeInTheDocument();
    expect(screen.queryByText("Bucket discovery failed")).not.toBeInTheDocument();
    expect(screen.getByText("Refreshing buckets.")).toBeInTheDocument();

    await act(async () => {
      refreshBuckets.resolve([
        { name: "fresh-shell", status: "verified" as const, manuallyPinned: false },
      ]);
      await refreshBuckets.promise;
    });

    await waitFor(() => expect(screen.queryByText("Refreshing buckets.")).not.toBeInTheDocument());
    expect(screen.getByLabelText("Open bucket fresh-shell")).toBeInTheDocument();
  });
});
