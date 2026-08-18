/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { RendererSnapshot } from "../../../../shared/types.js";
import {
  deferred,
  emitNativeMenuCommand,
  installAppTestHooks,
  makeSnapshot,
  makeState,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

describe("command native menu flow", () => {
  installAppTestHooks();

  it("opens the command palette from the native menu with a fresh query", async () => {
    const { api } = await renderWithMockApi({
      state: {
        bucket: undefined,
        loaded: false,
      },
    });
    const user = userEvent.setup();

    await emitNativeMenuCommand(api, "command-palette");
    const firstInput = await screen.findByRole("combobox", { name: "Command palette" });
    await user.type(firstInput, "zzzzzz");
    const firstResults = screen.getByRole("listbox", { name: "Command results" });
    const emptyState = within(firstResults)
      .getByText("No commands match “zzzzzz”.")
      .closest('[data-slot="command-empty"]');
    expect(emptyState).toHaveAttribute("aria-live", "polite");
    expect(emptyState).toHaveTextContent("No commands match “zzzzzz”.");

    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("combobox", { name: "Command palette" })).not.toBeInTheDocument(),
    );

    await emitNativeMenuCommand(api, "command-palette");
    const reopenedInput = await screen.findByRole("combobox", { name: "Command palette" });
    const results = screen.getByRole("listbox", { name: "Command results" });
    const paletteResults = within(results);

    expect(reopenedInput).toHaveValue("");
    expect(paletteResults.getByRole("option", { name: "Refresh" })).toBeInTheDocument();
    expect(paletteResults.queryByRole("status")).not.toBeInTheDocument();
  });

  it("uses native menu commands without rendering a duplicate app menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    expect(screen.queryByRole("button", { name: "Providers menu" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "File menu" })).not.toBeInTheDocument();
    const opener = await screen.findByRole("textbox", { name: "Path or S3 URI" });
    opener.focus();

    await emitNativeMenuCommand(api, "new-connection");

    const dialog = await screen.findByRole("dialog", { name: "New Connection" });
    await waitFor(() => expect(within(dialog).getByLabelText("Display name")).toHaveFocus());

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "New Connection" })).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it("ignores native layout commands before the startup snapshot loads", async () => {
    const snapshotLoad = deferred<RendererSnapshot>();
    const { api } = await renderWithMockApi({
      api: {
        snapshot: vi.fn(() => snapshotLoad.promise),
      },
    });

    await emitNativeMenuCommand(api, "toggle-inspector");
    await emitNativeMenuCommand(api, "toggle-transfers");
    await emitNativeMenuCommand(api, "toggle-diagnostics");

    await nextTick();
    expect(api.setLayout).not.toHaveBeenCalled();
    expect(screen.queryByText("Diagnostics")).not.toBeInTheDocument();

    await act(async () => {
      snapshotLoad.resolve(makeSnapshot(makeState()));
      await snapshotLoad.promise;
    });
    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
  });

  it("runs tab, path, and diagnostics commands from the native menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await emitNativeMenuCommand(api, "focus-path");
    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: "Path or S3 URI" })).toHaveFocus(),
    );

    await emitNativeMenuCommand(api, "toggle-diagnostics");

    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ diagnosticsOpen: true }),
      ),
    );
    expect(await screen.findByLabelText("Diagnostics")).toBeInTheDocument();

    const layoutCallCount = vi.mocked(api.setLayout).mock.calls.length;
    await emitNativeMenuCommand(api, "toggle-diagnostics");
    await nextTick();

    expect(api.setLayout).toHaveBeenCalledTimes(layoutCallCount);
    const diagnostics = screen.getByRole("dialog", { name: "Diagnostics" });
    expect(diagnostics).toBeInTheDocument();

    await user.click(within(diagnostics).getByRole("button", { name: "Close" }));

    await waitFor(() => {
      const closedDiagnostics = screen.queryByLabelText("Diagnostics");
      expect(closedDiagnostics?.hasAttribute("data-closed") ?? true).toBe(true);
    });

    await emitNativeMenuCommand(api, "toggle-inspector");

    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ inspectorOpen: false }),
      ),
    );

    await emitNativeMenuCommand(api, "new-tab");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          historyBack: [],
          historyForward: [],
          loaded: false,
          prefix: "",
          selectedKeys: [],
          selectedRowIds: [],
        }),
      ),
    );
    const newTab = vi.mocked(api.updateTab).mock.calls.at(-1)?.[0];
    expect(newTab).toBeDefined();

    await emitNativeMenuCommand(api, "close-tab");

    await waitFor(() => expect(api.closeTab).toHaveBeenLastCalledWith(newTab!.id));
  });
});
