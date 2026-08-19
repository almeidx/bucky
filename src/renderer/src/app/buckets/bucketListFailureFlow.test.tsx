/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { NormalizedError } from "../../../../shared/types.js";
import { chooseSidebarBucketAction } from "../../components/chrome/sidebarBucketActionsTestHelpers.js";
import { installAppTestHooks, nextTick, renderWithMockApi } from "../../test/appTestHarness.js";

describe("bucket list failure flow", () => {
  installAppTestHooks();

  it("shows failed bucket discovery as a visible sidebar status", async () => {
    const discoveryError: NormalizedError = {
      category: "access-denied",
      title: "Access denied",
      message: "Bucket discovery was denied.",
      hint: "Manually pin buckets when ListBuckets is unavailable.",
    };
    await renderWithMockApi({
      api: {
        listBuckets: vi.fn(async () => {
          throw discoveryError;
        }),
      },
    });
    const user = userEvent.setup();

    expect(await screen.findByText("Bucket discovery was denied.")).toBeInTheDocument();
    expect(
      screen.getByText("Manually pin buckets when ListBuckets is unavailable."),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add manual bucket" }));
    expect(await screen.findByRole("dialog", { name: "Manual Bucket" })).toBeInTheDocument();
    expect(screen.getByLabelText("Bucket name")).toHaveFocus();
  });

  it("shows failed connection-shell bucket discovery without stale buckets", async () => {
    const listBuckets = vi.fn(async () => {
      throw new Error("ListBuckets is disabled.");
    });
    const { api } = await renderWithMockApi({
      state: {
        bucket: undefined,
        loaded: false,
      },
      api: { listBuckets },
    });

    const failureAlert = await screen.findByRole("alert");

    expect(within(failureAlert).getByText("Bucket discovery failed")).toBeInTheDocument();
    expect(within(failureAlert).getByText("ListBuckets is disabled.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Open bucket example-backups")).not.toBeInTheDocument();
    expect(screen.queryByText("manifest.json")).not.toBeInTheDocument();
    expect(api.listPrefix).not.toHaveBeenCalled();
  });

  it("uses a safe fallback for primitive bucket discovery failures", async () => {
    await renderWithMockApi({
      api: {
        listBuckets: vi.fn(async () => {
          throw "bucket bridge closed unexpectedly";
        }),
      },
    });

    expect(await screen.findByText("Bucket discovery failed.")).toBeInTheDocument();
    expect(screen.queryByText("bucket bridge closed unexpectedly")).not.toBeInTheDocument();
  });

  it("keeps visible buckets when explicit bucket refresh fails", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const listBuckets = vi
      .fn()
      .mockResolvedValueOnce([
        { name: "example-backups", status: "verified" as const, manuallyPinned: false },
        { name: "logs", status: "verified" as const, manuallyPinned: false },
      ])
      .mockRejectedValueOnce(new Error("Bucket discovery denied."))
      .mockResolvedValueOnce([
        { name: "example-backups", status: "verified" as const, manuallyPinned: false },
        { name: "logs", status: "verified" as const, manuallyPinned: false },
      ]);
    const { api } = await renderWithMockApi({ api: { listBuckets } });
    const user = userEvent.setup();

    expect(await screen.findByLabelText("Open bucket example-backups")).toBeInTheDocument();
    expect(screen.getByLabelText("Open bucket logs")).toBeInTheDocument();
    process.on("unhandledRejection", onUnhandled);
    try {
      await chooseSidebarBucketAction(user, "Refresh buckets");

      const failureAlert = await screen.findByRole("alert");
      expect(within(failureAlert).getByText("Bucket refresh failed")).toBeInTheDocument();
      expect(within(failureAlert).getByText("Bucket discovery denied.")).toBeInTheDocument();
      expect(failureAlert.closest('[data-slot="sidebar-menu"]')).toBeNull();
      expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();
      expect(screen.getByLabelText("Open bucket logs")).toBeInTheDocument();
      expect(api.listBuckets).toHaveBeenCalledTimes(2);
      await user.click(within(failureAlert).getByRole("button", { name: "Retry bucket refresh" }));

      await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
      expect(api.listBuckets).toHaveBeenCalledTimes(3);
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("keeps the restored active bucket visible when startup bucket discovery fails", async () => {
    const listBuckets = vi.fn(async () => {
      throw new Error("Bucket discovery denied.");
    });
    const listPrefix = vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "",
      rows: [
        {
          id: "object:manifest.json",
          type: "object" as const,
          key: "manifest.json",
          displayName: "manifest.json",
          size: 3481,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const { api } = await renderWithMockApi({ api: { listBuckets, listPrefix } });

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    await waitFor(() => expect(api.listBuckets).toHaveBeenCalledOnce());
    const bucketButton = await screen.findByRole("button", {
      name: "Open bucket example-backups",
    });

    expect(bucketButton).toHaveAttribute("aria-current", "page");
    expect(within(bucketButton).getByText("pinned")).toBeInTheDocument();
    expect(
      within(bucketButton.closest('[data-slot="sidebar-menu-item"]') as HTMLElement).getByLabelText(
        "Bucket status: unverified",
      ),
    ).toHaveTextContent("unverified");
    expect(screen.getByText("Bucket discovery denied.")).toBeInTheDocument();
  });
});
