/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type {
  AppState,
  BrowseTabState,
  RendererSnapshot,
  TabId,
} from "../../../../shared/types.js";
import {
  deferred,
  getObjectTableScrollElement,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeSnapshot,
  makeState,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";

describe("workspace new tab stale flow", () => {
  installAppTestHooks();

  it("clears the previous browser state when the new tab snapshot arrives before persistence", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState();
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    await selectManifest(user);
    expect(screen.getByRole("heading", { name: "manifest.json" })).toBeInTheDocument();
    expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(async (newTab) => {
      const newTabState: AppState = {
        ...initialState,
        activeTabId: newTab.id,
        tabs: [...initialState.tabs, newTab],
      };
      pushSnapshot?.(makeSnapshot(newTabState));
      return newTabState;
    });

    await user.click(screen.getByLabelText("New tab"));

    await waitFor(() => expect(api.updateTab).toHaveBeenCalledOnce());
    const objectList = screen.getByLabelText("Object list");
    expect(within(objectList).queryByText("manifest.json")).not.toBeInTheDocument();
    expect(
      within(getObjectTableScrollElement(objectList)).getByText("Choose a connection."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "manifest.json" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Open bucket example-backups")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Tab context changed. Repeat the tab action to continue."),
    ).not.toBeInTheDocument();
  });

  it("does not restore stale active tabs after delayed new tab responses", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const newTabPersistence = deferred<AppState>();
    const initialState = makeState();
    const staleNewTab: BrowseTabState = {
      id: "tab_stale_new" as TabId,
      prefix: "",
      filterText: "",
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
    };
    const staleNewTabState: AppState = {
      ...initialState,
      activeTabId: staleNewTab.id,
      tabs: [...initialState.tabs, staleNewTab],
    };
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => newTabPersistence.promise);

    await user.click(screen.getByLabelText("New tab"));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          prefix: "",
          selectedKeys: [],
          loaded: false,
        }),
      ),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      newTabPersistence.resolve(staleNewTabState);
      await newTabPersistence.promise;
    });

    expect(
      await screen.findByText("Tab context changed. Repeat the tab action to continue."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    expect(screen.queryByText("Choose a connection.")).not.toBeInTheDocument();
  });
});
