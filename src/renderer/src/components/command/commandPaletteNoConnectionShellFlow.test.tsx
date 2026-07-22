/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState, TabId } from "../../../../shared/types.js";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";

describe("command palette no-connection shell flow", () => {
  installAppTestHooks();

  it("opens new connection dialogs from restored no-connection shells", async () => {
    await renderNoConnectionShell();
    const user = userEvent.setup();

    expect(await screen.findByText("0 connections")).toBeInTheDocument();
    expect(screen.getByText("0 buckets")).toBeInTheDocument();
    expect(screen.queryByLabelText("Open bucket example-backups")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "New connection" }));

    const dialog = await screen.findByRole("dialog", { name: "New Connection dialog" });
    const connectionDialog = within(dialog);
    expect(connectionDialog.getByRole("heading", { name: "New Connection" })).toBeInTheDocument();
    expect(connectionDialog.getByLabelText("Display name")).toHaveValue("");
    expect(connectionDialog.getByLabelText("Provider")).toHaveValue("custom");
    expect(connectionDialog.getByLabelText("Endpoint URL")).toHaveValue("");

    const backdrop = document.querySelector("[data-slot='dialog-overlay']");
    expect(backdrop).toBeInstanceOf(HTMLElement);
    await waitFor(() => expect(connectionDialog.getByLabelText("Close dialog")).toHaveFocus());
    fireEvent.click(backdrop as HTMLElement);

    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "New Connection dialog" }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByText("0 connections")).toBeInTheDocument();
    expect(screen.getByText("0 buckets")).toBeInTheDocument();
  });

  it("limits command palette actions in restored no-connection shells", async () => {
    const { api } = await renderNoConnectionShell();
    const user = userEvent.setup();

    expect(await screen.findByText("0 connections")).toBeInTheDocument();
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.listBuckets).mockClear();
    vi.mocked(api.listPrefix).mockClear();

    await user.keyboard("{Control>}k{/Control}");
    const palette = await screen.findByRole("textbox", { name: "Command palette" });
    await user.type(palette, "bucket");

    const results = document.querySelector(".palette-results");
    expect(results).toBeInstanceOf(HTMLElement);
    const resultView = within(results as HTMLElement);
    expect(resultView.getByText("No matching commands")).toBeInTheDocument();
    expect(resultView.queryByRole("button", { name: "Add Manual Bucket" })).not.toBeInTheDocument();
    expect(resultView.queryByRole("button", { name: "Refresh Buckets" })).not.toBeInTheDocument();
    expect(resultView.queryByRole("button", { name: /Open Bucket:/u })).not.toBeInTheDocument();

    await user.clear(palette);
    await user.type(palette, "connection");
    expect(resultView.getByRole("button", { name: "New Connection" })).toBeInTheDocument();
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(api.listBuckets).not.toHaveBeenCalled();
    expect(api.listPrefix).not.toHaveBeenCalled();
  });
});

async function renderNoConnectionShell() {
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

  return renderWithMockApi({
    appState: {
      schemaVersion: 1,
      activeTabId: shellTab.id,
      tabs: [shellTab],
      layout: {
        inspectorOpen: true,
        transferDrawerOpen: true,
        diagnosticsOpen: false,
      },
      recentReports: [],
    },
    config: { connections: [] },
  });
}
