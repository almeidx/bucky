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
  connectionId,
  emitNativeMenuCommand,
  getObjectTableScrollElement,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeSnapshot,
  makeState,
  nextTick,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";

describe("workspace new tab flow", () => {
  installAppTestHooks();

  it("opens a new tab without showing stale rows from the previous tab", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();

    await user.click(screen.getByLabelText("New tab"));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          prefix: "",
          selectedKeys: [],
          loaded: false,
          historyBack: [],
          historyForward: [],
        }),
      ),
    );
    const newTab = vi.mocked(api.updateTab).mock.lastCall?.[0];
    expect(newTab).not.toHaveProperty("connectionId");
    expect(newTab).not.toHaveProperty("bucket");
    const objectList = screen.getByLabelText("Object list");
    expect(within(objectList).queryByText("manifest.json")).not.toBeInTheDocument();
    expect(
      within(getObjectTableScrollElement(objectList)).getByText("Choose a connection."),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Open bucket example-backups")).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Activate tab New tab" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("tab", { name: "Activate tab New tab" })).toHaveFocus();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
    expect(screen.getByLabelText("Back")).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByLabelText("Forward")).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByLabelText("Up one level")).toHaveAttribute("aria-disabled", "true");
  });

  it("shows immediate pending feedback and coalesces duplicate creation commands", async () => {
    const initialState = makeState();
    const persistence = Promise.withResolvers<AppState>();
    const { api } = await renderWithMockApi({ appState: initialState });
    const user = userEvent.setup();

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => persistence.promise);

    await user.click(screen.getByRole("button", { name: "New tab" }));

    const createButton = screen.getByRole("button", { name: "New tab" });
    expect(createButton).toBeDisabled();
    expect(createButton).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("status", { name: "Creating new tab" })).toBeInTheDocument();
    await emitNativeMenuCommand(api, "new-tab");
    expect(api.updateTab).toHaveBeenCalledOnce();

    const newTab = vi.mocked(api.updateTab).mock.calls[0]?.[0];
    expect(newTab).toBeDefined();
    await act(async () => {
      persistence.resolve({
        ...initialState,
        activeTabId: newTab!.id,
        tabs: [...initialState.tabs, newTab!],
      });
      await persistence.promise;
    });

    await waitFor(() => expect(createButton).not.toBeDisabled());
    expect(screen.getByRole("tab", { name: "Activate tab New tab" })).toHaveFocus();
  });

  it("keeps focus on the new blank tab after the command palette closes", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    await user.keyboard("{Control>}k{/Control}");
    const palette = await screen.findByRole("dialog", { name: "Command palette" });
    await user.click(within(palette).getByRole("option", { name: "New Tab" }));

    await waitFor(() => expect(palette).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "Activate tab New tab" })).toHaveFocus(),
    );
  });

  it("surfaces failed new tab creation without unhandled rejection", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(screen.getByLabelText("New tab"));

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({
            prefix: "",
            selectedKeys: [],
            loaded: false,
            historyBack: [],
            historyForward: [],
          }),
        ),
      );
      expect(
        screen.getAllByText("New tab failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.getByText("manifest.json")).toBeInTheDocument();
      expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("clears the previous browser state when the new tab snapshot arrives before persistence", async () => {
    const initialState = makeState();
    const { api, waitForSnapshotPush } = await renderWithSnapshotPush(initialState);
    const user = userEvent.setup();

    await selectManifest(user);
    expect(screen.getByRole("heading", { name: "manifest.json" })).toBeInTheDocument();
    expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();
    const pushSnapshot = await waitForSnapshotPush();
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(async (newTab) => {
      const newTabState: AppState = {
        ...initialState,
        activeTabId: newTab.id,
        tabs: [...initialState.tabs, newTab],
      };
      pushSnapshot(makeSnapshot(newTabState));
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
    const newTabPersistence = Promise.withResolvers<AppState>();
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
    const { api, waitForSnapshotPush } = await renderWithSnapshotPush(initialState);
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
    const pushSnapshot = await waitForSnapshotPush();
    act(() => {
      pushSnapshot(switchedSnapshot);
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

  it("recovers connection selection when restored active tab state is missing", async () => {
    const restoredState = makeState();
    restoredState.activeTabId = "tab_missing" as TabId;
    const { api } = await renderWithMockApi({ appState: restoredState });
    const user = userEvent.setup();

    await screen.findByLabelText("Select connection AWS");
    expect(api.listPrefix).not.toHaveBeenCalled();

    await user.click(screen.getByLabelText("Select connection AWS"));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: undefined,
          prefix: "",
          filterText: "",
          selectedKeys: [],
          selectedRowIds: [],
          loaded: false,
          historyBack: [],
          historyForward: [],
        }),
      ),
    );
    const objectList = screen.getByLabelText("Object list");
    expect(
      within(getObjectTableScrollElement(objectList)).getByText(
        "Choose a bucket from Navigation to browse its objects.",
      ),
    ).toBeInTheDocument();
    expect(await screen.findByLabelText("Open bucket example-backups")).toBeInTheDocument();
    expect(api.listPrefix).not.toHaveBeenCalled();
  });
});

async function renderWithSnapshotPush(appState: AppState): Promise<{
  api: Awaited<ReturnType<typeof renderWithMockApi>>["api"];
  waitForSnapshotPush(): Promise<(snapshot: RendererSnapshot) => void>;
}> {
  let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
  const { api } = await renderWithMockApi({
    appState,
    api: {
      onSnapshotChanged: vi.fn((callback) => {
        pushSnapshot = callback;
        return () => undefined;
      }),
    },
  });

  return {
    api,
    async waitForSnapshotPush() {
      await waitFor(() => expect(pushSnapshot).toBeDefined());
      return pushSnapshot!;
    },
  };
}
