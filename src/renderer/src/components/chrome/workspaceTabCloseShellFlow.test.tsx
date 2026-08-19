/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState, TabId } from "../../../../shared/types.js";
import {
  connectionId,
  emitNativeMenuCommand,
  getObjectTableScrollElement,
  installAppTestHooks,
  makeState,
  renderWithMockApi,
  tabId,
} from "../../test/appTestHarness.js";

describe("workspace tab close shell flow", () => {
  installAppTestHooks();

  it("closes into an empty shell tab without showing a refresh affordance", async () => {
    const shellTab: BrowseTabState = {
      id: "tab_shell" as TabId,
      prefix: "",
      filterText: "",
      selectedKeys: [],
      loaded: false,
    };
    const state = makeState();
    const active = state.tabs[0]!;
    state.tabs = [active, shellTab];
    const { api } = await renderWithMockApi({ appState: state });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    vi.mocked(api.listPrefix).mockClear();

    await user.keyboard("{Control>}w{/Control}");

    await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(tabId));
    const objectList = screen.getByLabelText("Object list");
    expect(within(objectList).queryByText("manifest.json")).not.toBeInTheDocument();
    expect(
      within(getObjectTableScrollElement(objectList)).getByText("Choose a connection."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Refresh to load" })).not.toBeInTheDocument();
    expect(api.listPrefix).not.toHaveBeenCalled();
  });

  it("closes into a connection shell tab without refreshing a prefix", async () => {
    const connectionShellTab: BrowseTabState = {
      id: "tab_connection_shell" as TabId,
      connectionId,
      prefix: "",
      filterText: "",
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
      historyBack: [],
      historyForward: [],
    };
    const state = makeState();
    const active = state.tabs[0]!;
    state.tabs = [active, connectionShellTab];
    const { api } = await renderWithMockApi({ appState: state });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    vi.mocked(api.listPrefix).mockClear();
    vi.mocked(api.listBuckets).mockClear();

    await user.keyboard("{Control>}w{/Control}");

    await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(tabId));
    const objectList = screen.getByLabelText("Object list");
    expect(
      within(getObjectTableScrollElement(objectList)).getByText(
        "Choose a bucket from Navigation to browse its objects.",
      ),
    ).toBeInTheDocument();
    expect(await screen.findByLabelText("Open bucket example-backups")).toBeInTheDocument();
    expect(api.listBuckets).toHaveBeenCalledWith(connectionId);
    expect(api.listPrefix).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Refresh to load" })).not.toBeInTheDocument();
  });

  it("closes the active no-connection shell tab without loading buckets or prefixes", async () => {
    const shellTab: BrowseTabState = {
      id: "tab_shell" as TabId,
      prefix: "",
      filterText: "",
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
      historyBack: [],
      historyForward: [],
    };
    const state = makeState();
    state.activeTabId = shellTab.id;
    state.tabs = [shellTab];
    const { api } = await renderWithMockApi({ appState: state });

    await screen.findByLabelText("Close tab New tab");
    vi.mocked(api.closeTab).mockClear();
    vi.mocked(api.listBuckets).mockClear();
    vi.mocked(api.listPrefix).mockClear();

    await emitNativeMenuCommand(api, "close-tab");

    expect(api.closeTab).toHaveBeenCalledWith(shellTab.id);
    expect(api.listBuckets).not.toHaveBeenCalled();
    expect(api.listPrefix).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Close tab New tab")).toBeInTheDocument();
    expect(screen.getByLabelText("Select connection AWS")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Refresh to load" })).not.toBeInTheDocument();
  });
});
