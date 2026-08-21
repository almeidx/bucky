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
import { captureUnhandledRejections } from "./objectListSelectionPersistenceFlowTestHelpers.js";
import { renderWithSnapshotSwitch } from "./objectListSnapshotSwitchTestHelpers.js";

installAppTestHooks();

describe("object list refresh indicator flow", () => {
  it("tracks repeated manual refreshes from pending to completion without duplicate dispatches", async () => {
    const firstRefresh = Promise.withResolvers<ListPrefixResult>();
    const secondRefresh = Promise.withResolvers<ListPrefixResult>();
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    vi.mocked(api.listPrefix).mockClear();
    vi.mocked(api.listPrefix)
      .mockImplementationOnce(() => firstRefresh.promise)
      .mockImplementationOnce(() => secondRefresh.promise);

    await user.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(api.listPrefix).toHaveBeenCalledTimes(1));
    const refreshButton = screen.getByRole("button", { name: "Refresh" });
    expectRefreshButtonState(refreshButton, { disabled: true, spinning: true });

    await user.click(refreshButton);
    expect(api.listPrefix).toHaveBeenCalledTimes(1);

    await act(async () => {
      firstRefresh.resolve(prefixResult([startupRow("first-refresh.txt")]));
      await firstRefresh.promise;
    });

    expect(await screen.findByText("first-refresh.txt")).toBeInTheDocument();
    expectRefreshButtonState(screen.getByRole("button", { name: "Refresh" }), {
      disabled: false,
      spinning: false,
    });

    await user.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(api.listPrefix).toHaveBeenCalledTimes(2));
    expectRefreshButtonState(screen.getByRole("button", { name: "Refresh" }), {
      disabled: true,
      spinning: true,
    });

    await act(async () => {
      secondRefresh.resolve(prefixResult([startupRow("second-refresh.txt")]));
      await secondRefresh.promise;
    });

    expect(await screen.findByText("second-refresh.txt")).toBeInTheDocument();
    expectRefreshButtonState(screen.getByRole("button", { name: "Refresh" }), {
      disabled: false,
      spinning: false,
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
    expect(await screen.findAllByText("Prefix load failed.")).toHaveLength(2);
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
    await user.click(screen.getByRole("button", { name: "Refresh" }));

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    const refreshButton = screen.getByRole("button", { name: "Refresh" });
    expect(refreshButton.querySelector("svg")).toHaveClass("motion-safe:animate-spin");
    await act(async () => {
      refreshResult.reject(new Error("Provider offline"));
      await refreshResult.promise.catch(() => undefined);
    });

    expect(await screen.findByText("Provider offline")).toBeInTheDocument();
    expectRefreshButtonState(refreshButton, { disabled: false, spinning: false });
    expect(screen.getByText("manifest.json")).toBeInTheDocument();
    expect(screen.getByText("README.md")).toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(2);
  });

  it("offers an in-pane retry when manual refresh fails on an empty prefix", async () => {
    const listPrefix = vi
      .fn<BuckyApi["listPrefix"]>()
      .mockResolvedValueOnce(prefixResult([]))
      .mockRejectedValueOnce(new Error("Provider offline"))
      .mockResolvedValueOnce(prefixResult([startupRow("manifest.json", 3481)]));
    await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findAllByText("End of prefix.")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Refresh to load" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Refresh" }));

    expect(await screen.findAllByText("Provider offline")).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "Retry refresh" }));

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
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
      await user.click(screen.getByRole("button", { name: "Refresh" }));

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
        screen.getAllByText("Prefix state update failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.getByText("manifest.json")).toBeInTheDocument();
      const bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
      expect(
        within(
          bucketButton.closest('[data-slot="sidebar-menu-item"]') as HTMLElement,
        ).getByLabelText("Bucket status: verified"),
      ).toHaveTextContent("verified");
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

    await user.click(screen.getByRole("button", { name: "Refresh" }));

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
