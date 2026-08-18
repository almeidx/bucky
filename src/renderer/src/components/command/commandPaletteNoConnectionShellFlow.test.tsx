/* @vitest-environment happy-dom */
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

    expect(await screen.findByLabelText("Connection count: 0")).toHaveTextContent("0");
    expect(screen.getByLabelText("Bucket count: 0")).toHaveTextContent("0");
    expect(screen.queryByLabelText("Open bucket example-backups")).not.toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Connect your first storage account" }),
    ).toBeInTheDocument();
    const createConnection = screen.getByRole("button", { name: "Create connection" });
    expect(createConnection).toHaveFocus();

    await user.click(createConnection);

    const dialog = await screen.findByRole("dialog", { name: "New Connection" });
    const connectionDialog = within(dialog);
    expect(connectionDialog.getByRole("heading", { name: "New Connection" })).toBeInTheDocument();
    expect(dialog).toHaveAccessibleDescription("Configure a storage connection.");
    expect(connectionDialog.getByLabelText("Display name")).toHaveValue("");
    expect(connectionDialog.getByLabelText("Provider")).toHaveValue("custom");
    expect(connectionDialog.getByLabelText("Endpoint URL")).toHaveValue("");

    const backdrop = document.querySelector("[data-slot='dialog-overlay']");
    expect(backdrop).toBeInstanceOf(HTMLElement);
    await waitFor(() => expect(connectionDialog.getByLabelText("Display name")).toHaveFocus());
    expect(connectionDialog.getByRole("button", { name: "Import connections" })).not.toHaveFocus();
    fireEvent.click(backdrop as HTMLElement);

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "New Connection" })).not.toBeInTheDocument(),
    );
    expect(screen.getByLabelText("Connection count: 0")).toHaveTextContent("0");
    expect(screen.getByLabelText("Bucket count: 0")).toHaveTextContent("0");
    expect(createConnection).toHaveFocus();
  });

  it("starts the existing import discovery flow from first-run guidance", async () => {
    const { api } = await renderNoConnectionShell();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Import connections" }));

    const dialog = await screen.findByRole("dialog", { name: "Import Connections" });
    expect(api.importCandidates).toHaveBeenCalledOnce();
    expect(within(dialog).getByText("No importable profiles found")).toBeInTheDocument();
    expect(dialog).toHaveAccessibleDescription(
      "Select one detected profile and review its security requirements before import.",
    );
  });

  it("limits command palette actions in restored no-connection shells", async () => {
    const { api } = await renderNoConnectionShell();
    const user = userEvent.setup();

    expect(await screen.findByLabelText("Connection count: 0")).toHaveTextContent("0");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.listBuckets).mockClear();
    vi.mocked(api.listPrefix).mockClear();

    await user.keyboard("{Control>}k{/Control}");
    const palette = await screen.findByRole("combobox", { name: "Command palette" });
    await user.type(palette, "bucket");

    const results = screen.getByRole("listbox", { name: "Command results" });
    const resultView = within(results);
    expect(resultView.getByText("No commands match “bucket”.")).toBeInTheDocument();
    expect(resultView.queryByRole("option", { name: "Add Manual Bucket" })).not.toBeInTheDocument();
    expect(resultView.queryByRole("option", { name: "Refresh Buckets" })).not.toBeInTheDocument();
    expect(resultView.queryByRole("option", { name: /Open Bucket:/u })).not.toBeInTheDocument();

    await user.clear(palette);
    await user.type(palette, "connection");
    expect(resultView.getByRole("option", { name: "New Connection" })).not.toHaveAttribute(
      "aria-describedby",
    );
    expect(resultView.queryByText("Selection")).not.toBeInTheDocument();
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
