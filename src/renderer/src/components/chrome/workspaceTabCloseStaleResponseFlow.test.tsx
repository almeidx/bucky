/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { AppState, RendererSnapshot } from "../../../../shared/types.js";
import {
  deferred,
  installAppTestHooks,
  makeSnapshot,
  makeState,
  renderWithMockApi,
  tabId,
} from "../../test/appTestHarness.js";
import { dbSnapshotsTab, logsArchiveTab } from "./workspaceTabCloseFlowTestHelpers.js";

type CloseTab = BuckyApi["closeTab"];
type OnSnapshotChanged = BuckyApi["onSnapshotChanged"];

describe("workspace tab close stale response flow", () => {
  installAppTestHooks();

  it("accepts the successful close snapshot broadcast as its own successor", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const secondTab = dbSnapshotsTab();
    const initialState = makeState();
    const active = initialState.tabs[0]!;
    initialState.tabs = [active, secondTab];
    const closeState: AppState = {
      ...initialState,
      activeTabId: secondTab.id,
      tabs: [secondTab],
    };
    const listPrefix = vi.fn<BuckyApi["listPrefix"]>(async (request) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows: [],
      isTruncated: false,
      loadedCount: 0,
      statusMessage: "End of prefix.",
    }));
    const closeTab = vi.fn<CloseTab>(async () => {
      pushSnapshot?.(makeSnapshot(closeState));
      return closeState;
    });
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        closeTab,
        listPrefix,
        onSnapshotChanged: vi.fn<OnSnapshotChanged>((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    await user.keyboard("{Control>}w{/Control}");

    await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(tabId));
    await waitFor(() => expect(listPrefix).toHaveBeenCalled());
    expect(
      screen.queryByText("Tab context changed. Repeat the tab action to continue."),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Activate tab s3://db-snapshots/" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("does not restore stale active tabs after delayed tab close responses", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const closeTab = deferred<AppState>();
    const secondTab = dbSnapshotsTab();
    const thirdTab = logsArchiveTab();
    const initialState = makeState();
    const active = initialState.tabs[0]!;
    initialState.tabs = [active, secondTab];
    const staleCloseState: AppState = {
      ...initialState,
      activeTabId: secondTab.id,
      tabs: [secondTab],
    };
    const switchedSnapshot = makeSnapshot({
      ...initialState,
      activeTabId: thirdTab.id,
      tabs: [active, secondTab, thirdTab],
    });
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        closeTab: vi.fn<CloseTab>(() => closeTab.promise),
        onSnapshotChanged: vi.fn<OnSnapshotChanged>((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    vi.mocked(api.listPrefix).mockClear();

    await user.keyboard("{Control>}w{/Control}");

    await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(tabId));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      closeTab.resolve(staleCloseState);
      await closeTab.promise;
    });

    expect(
      await screen.findByText("Tab context changed. Repeat the tab action to continue."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    expect(api.listPrefix).not.toHaveBeenCalled();
  });
});
