/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { AppState, RendererSnapshot } from "../../../../../shared/types.js";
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

describe("object list startup prefix persistence guards", () => {
  installAppTestHooks();

  it("does not apply startup prefix state after active tab changes during persistence", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const firstPage = deferred<ListPrefixResult>();
    const persistedState = deferred<AppState>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const listPrefix = vi.fn<BuckyApi["listPrefix"]>(() => firstPage.promise);
    const updateTab = vi.fn<BuckyApi["updateTab"]>(() => persistedState.promise);
    await renderWithMockApi({
      appState: initialState,
      api: {
        listPrefix,
        onSnapshotChanged: vi.fn<BuckyApi["onSnapshotChanged"]>((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
        updateTab,
      },
    });

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    await act(async () => {
      firstPage.resolve(prefixResult([startupRow("persisted-late-startup.txt")]));
      await firstPage.promise;
    });
    await waitFor(() =>
      expect(updateTab).toHaveBeenCalledWith(expect.objectContaining({ loaded: true })),
    );

    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      persistedState.resolve({
        ...initialState,
        tabs: [
          {
            ...initialState.tabs[0]!,
            loaded: true,
          },
        ],
      });
      await persistedState.promise;
    });

    expect(
      await screen.findAllByText("Tab activation changed. Select the tab again to load it."),
    ).not.toHaveLength(0);
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });
});
