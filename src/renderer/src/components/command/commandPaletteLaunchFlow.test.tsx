/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  emitNativeMenuCommand,
  installAppTestHooks,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import {
  openCommandPaletteWithControlK,
  openCommandPaletteWithMetaK,
} from "./commandPaletteFlowTestHelpers.js";

describe("command palette launch flow", () => {
  installAppTestHooks();

  it("opens the command palette with Ctrl-K", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    const input = await openCommandPaletteWithControlK(user);

    expect(input).toHaveFocus();
    expect(
      within(screen.getByRole("dialog", { name: "Command palette" })).getByRole("button", {
        name: "Close dialog",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Refresh")).toBeInTheDocument();
    expect(screen.getByText("Edit Active Connection")).toBeInTheDocument();
    expect(screen.getByText("Test Active Connection")).toBeInTheDocument();
    expect(screen.getByText("Select All Loaded")).toBeInTheDocument();
    expect(screen.queryByText("Download Selection")).not.toBeInTheDocument();
    expect(screen.queryByText("Copy Keys")).not.toBeInTheDocument();
  });

  it("opens the command palette with Meta-K", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    const input = await openCommandPaletteWithMetaK(user);

    expect(input).toHaveFocus();
    expect(screen.getByText("Refresh")).toBeInTheDocument();
    expect(screen.getByText("Select All Loaded")).toBeInTheDocument();
  });

  it("keeps keyboard and native workspace shortcuts out of an open dialog", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await emitNativeMenuCommand(api, "new-connection");
    const dialog = await screen.findByRole("dialog", { name: "New Connection" });
    const cancelButton = within(dialog).getByRole("button", { name: "Cancel" });
    cancelButton.focus();
    vi.mocked(api.closeTab).mockClear();

    await user.keyboard("{Control>}k{/Control}");
    await user.keyboard("{Control>}w{/Control}");
    await emitNativeMenuCommand(api, "command-palette");
    await emitNativeMenuCommand(api, "close-tab");
    await nextTick();

    expect(dialog).toBeInTheDocument();
    expect(cancelButton).toHaveFocus();
    expect(screen.queryByRole("combobox", { name: "Command palette" })).not.toBeInTheDocument();
    expect(api.closeTab).not.toHaveBeenCalled();
  });

  it("keeps keyboard and native workspace shortcuts out of an open dropdown menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /^Theme:/ }));
    const menu = await screen.findByRole("menu");

    await user.keyboard("{Control>}k{/Control}");
    await emitNativeMenuCommand(api, "command-palette");
    await nextTick();

    expect(menu).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Command palette" })).not.toBeInTheDocument();
  });
});
