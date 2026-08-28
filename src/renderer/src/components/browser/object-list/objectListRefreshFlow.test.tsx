/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import { installAppTestHooks, nextTick, renderWithMockApi } from "../../../test/appTestHarness.js";
import {
  prefixResult,
  startupRow,
  type ListPrefixResult,
} from "./objectListPrefixListingFlowTestHelpers.js";
import { expectRefreshButtonState } from "./objectListRefreshFlowTestHelpers.js";
import {
  captureUnhandledRejections,
  manifestTableRow,
} from "./objectListSelectionPersistenceFlowTestHelpers.js";
import { renderWithSnapshotSwitch } from "./objectListSnapshotSwitchTestHelpers.js";

installAppTestHooks();

describe("object list refresh indicator flow", () => {
  it("tracks repeated manual refreshes from pending to completion", async () => {
    const firstRefresh = Promise.withResolvers<ListPrefixResult>();
    const secondRefresh = Promise.withResolvers<ListPrefixResult>();
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    vi.mocked(api.listPrefix).mockClear();
    vi.mocked(api.listPrefix)
      .mockImplementationOnce(() => firstRefresh.promise)
      .mockImplementationOnce(() => secondRefresh.promise);

    await user.click(screen.getByRole("button", { name: "Refresh objects" }));
    await waitFor(() => expect(api.listPrefix).toHaveBeenCalledTimes(1));
    const refreshButton = screen.getByRole("button", { name: "Cancel refresh" });
    expectRefreshButtonState(refreshButton, { busy: true, disabled: false });
    expect(refreshButton).toHaveFocus();
    const announcedStatus = screen.getByText("Refreshing objects.");
    expect(announcedStatus).toHaveAttribute("aria-atomic", "true");
    expect(announcedStatus).toHaveAttribute("aria-live", "polite");
    expect(announcedStatus.closest('[aria-busy="true"]')).toBeNull();
    expect(
      within(screen.getByRole("toolbar", { name: "Object browser" })).queryByRole("status"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("grid", { name: "Object list" }).closest('[aria-busy="true"]'),
    ).not.toBeNull();

    const browserStatus = screen.getByRole("contentinfo", { name: "Browser status" });
    expect(within(browserStatus).queryByRole("button", { name: "Cancel refresh" })).toBeNull();
    expect(within(browserStatus).queryByText("Refreshing", { exact: true })).toBeNull();

    await act(async () => {
      firstRefresh.resolve(prefixResult([startupRow("first-refresh.txt")]));
      await firstRefresh.promise;
    });

    expect(await screen.findByText("first-refresh.txt")).toBeInTheDocument();
    expectRefreshButtonState(screen.getByRole("button", { name: "Refresh objects" }), {
      busy: false,
      disabled: false,
    });
    expect(refreshButton).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Refresh objects" }));
    await waitFor(() => expect(api.listPrefix).toHaveBeenCalledTimes(2));
    expectRefreshButtonState(screen.getByRole("button", { name: "Cancel refresh" }), {
      busy: true,
      disabled: false,
    });

    await act(async () => {
      secondRefresh.resolve(prefixResult([startupRow("second-refresh.txt")]));
      await secondRefresh.promise;
    });

    expect(await screen.findByText("second-refresh.txt")).toBeInTheDocument();
    expectRefreshButtonState(screen.getByRole("button", { name: "Refresh objects" }), {
      busy: false,
      disabled: false,
    });
  });
});

describe("object list refresh failure flow", () => {
  it("uses a generic fallback when prefix loading fails with an unstructured error", async () => {
    const listPrefix = vi.fn(() => Promise.reject("provider failed"));
    await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findByRole("button", { name: "Refresh to load" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Refresh to load" }));
    expect(await screen.findAllByText("Refresh failed.")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Retry refresh" })).toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(2);
  });

  it("keeps loaded rows visible when manual refresh fails", async () => {
    const refreshResult = Promise.withResolvers<ListPrefixResult>();
    const listPrefix = vi
      .fn<BuckyApi["listPrefix"]>()
      .mockResolvedValueOnce(
        prefixResult([startupRow("manifest.json", 3481), startupRow("README.md", 1200)]),
      )
      .mockImplementationOnce(() => refreshResult.promise);
    await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    await user.click(manifestTableRow());
    expect(manifestTableRow()).toHaveAttribute("aria-selected", "true");
    await user.click(screen.getByRole("button", { name: "Refresh objects" }));

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    const refreshButton = screen.getByRole("button", { name: "Cancel refresh" });
    expectRefreshButtonState(refreshButton, { busy: true, disabled: false });
    expect(refreshButton).toHaveFocus();
    expect(manifestTableRow()).toHaveAttribute("aria-selected", "true");
    await act(async () => {
      refreshResult.reject(new Error("Provider offline"));
      await refreshResult.promise.catch(() => undefined);
    });

    expect(await screen.findByText("Provider offline")).toBeInTheDocument();
    expectRefreshButtonState(refreshButton, { busy: false, disabled: false });
    expect(refreshButton).toHaveFocus();
    expect(manifestTableRow()).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("README.md")).toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(2);
  });

  it("offers an in-pane retry when manual refresh fails on an empty prefix", async () => {
    const retryResult = Promise.withResolvers<ListPrefixResult>();
    const listPrefix = vi
      .fn<BuckyApi["listPrefix"]>()
      .mockResolvedValueOnce(prefixResult([]))
      .mockRejectedValueOnce(new Error("Provider offline"))
      .mockImplementationOnce(() => retryResult.promise);
    await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findAllByText("End of prefix.")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Refresh to load" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Refresh objects" }));

    expect(await screen.findAllByText("Provider offline")).toHaveLength(2);
    const retry = screen.getByRole("button", { name: "Retry refresh" });
    await user.click(retry);

    expect(retry).toHaveFocus();
    expect(retry).toHaveAccessibleName("Retry refresh");
    expect(retry).toHaveAttribute("aria-busy", "true");
    expect(retry).toHaveAttribute("aria-disabled", "true");
    expect(retry).toHaveTextContent("Refreshing objects");
    await user.click(retry);
    expect(listPrefix).toHaveBeenCalledTimes(3);

    await act(async () => {
      retryResult.resolve(prefixResult([startupRow("manifest.json", 3481)]));
      await retryResult.promise;
    });

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("grid", { name: "Object list" })).toHaveFocus());
    expect(listPrefix).toHaveBeenCalledTimes(3);
  });
});

describe("object list refresh persistence flow", () => {
  it("surfaces refresh state persistence failures without marking the bucket erroring", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    const rejections = captureUnhandledRejections();
    try {
      await user.click(screen.getByRole("button", { name: "Refresh objects" }));

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({
            bucket: "example-backups",
            loaded: true,
            selectedKeys: [],
            selectedRowIds: [],
          }),
        ),
      );
      expect(
        screen.getAllByText("Refresh state update failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.getByText("manifest.json")).toBeInTheDocument();
      const bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
      expect(
        within(
          bucketButton.closest('[data-slot="sidebar-menu-item"]') as HTMLElement,
        ).getByLabelText("Bucket status: verified"),
      ).toHaveAttribute("data-bucket-status", "verified");
      expect(within(bucketButton).queryByText("State store unavailable.")).not.toBeInTheDocument();
      await nextTick();
      expect(rejections.unhandled).toEqual([]);
    } finally {
      rejections.stop();
    }
  });
});

describe("object list refresh stale flow", () => {
  it("ignores manual refresh rows after active tab snapshot changes", async () => {
    const refreshGate = Promise.withResolvers<ListPrefixResult>();
    const { api, switchActiveTab } = await renderWithSnapshotSwitch();
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.listPrefix).mockClear();
    vi.mocked(api.listPrefix).mockImplementationOnce(() => refreshGate.promise);
    vi.mocked(api.updateTab).mockClear();

    await user.click(screen.getByRole("button", { name: "Refresh objects" }));

    await waitFor(() => expect(api.listPrefix).toHaveBeenCalledTimes(1));
    await switchActiveTab();
    await act(async () => {
      refreshGate.resolve({
        ...prefixResult([startupRow("late-refresh.txt", 99)]),
        statusMessage: "Late refresh complete.",
      });
      await refreshGate.promise;
    });

    expect(
      await screen.findByText("Prefix context changed. Refresh again to continue."),
    ).toBeInTheDocument();
    expect(screen.queryByText("late-refresh.txt")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    expect(api.updateTab).not.toHaveBeenCalled();
  });
});
