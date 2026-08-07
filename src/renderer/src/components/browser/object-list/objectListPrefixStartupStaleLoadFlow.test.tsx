/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { RendererSnapshot } from "../../../../../shared/types.js";
import {
  deferred,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";
import {
  prefixResult,
  startupRow,
  type ListPrefixResult,
} from "./objectListPrefixListingFlowTestHelpers.js";

describe("object list startup prefix active-tab guards", () => {
  installAppTestHooks();

  it("does not render startup prefix rows after active tab changes while loading", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const firstPage = deferred<ListPrefixResult>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const listPrefix = vi.fn<BuckyApi["listPrefix"]>(() => firstPage.promise);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        listPrefix,
        onSnapshotChanged: vi.fn<BuckyApi["onSnapshotChanged"]>((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    vi.mocked(api.updateTab).mockClear();

    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      firstPage.resolve(prefixResult([startupRow("late-startup.txt")]));
      await firstPage.promise;
    });

    expect(
      await screen.findAllByText("Tab activation changed. Select the tab again to load it."),
    ).not.toHaveLength(0);
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(screen.queryByText("late-startup.txt")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });

  it("does not surface startup prefix failures after active tab changes while loading", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const firstPage = deferred<ListPrefixResult>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const listPrefix = vi.fn<BuckyApi["listPrefix"]>(() => firstPage.promise);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        listPrefix,
        onSnapshotChanged: vi.fn<BuckyApi["onSnapshotChanged"]>((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(pushSnapshot).toBeDefined());

    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      firstPage.reject(new Error("Late startup prefix failure."));
      await firstPage.promise.catch(() => undefined);
    });

    expect(
      await screen.findAllByText("Tab activation changed. Select the tab again to load it."),
    ).not.toHaveLength(0);
    expect(screen.queryByText("Refresh to load.")).not.toBeInTheDocument();
    expect(screen.queryByText("Late startup prefix failure.")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    expect(api.updateTab).not.toHaveBeenCalled();
  });
});
