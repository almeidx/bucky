/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { connectionId, installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";

describe("command palette result keyboard flow", () => {
  installAppTestHooks();

  it("navigates command palette results with arrow keys and runs the active result", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await user.keyboard("{Control>}k{/Control}");
    const dialog = await screen.findByRole("dialog", { name: "Command palette" });
    const input = within(dialog).getByRole("combobox", { name: "Command palette" });
    const results = within(dialog).getByRole("listbox", { name: "Command results" });
    const paletteResults = within(results);
    const refresh = paletteResults.getByRole("option", { name: "Refresh" });
    expect(within(dialog).getByRole("combobox", { name: "Command palette" })).toHaveAttribute(
      "placeholder",
      "Type a command or search…",
    );
    expect(within(results).getByText("Workspace")).toBeInTheDocument();
    expect(within(results).getByText("Connections")).toBeInTheDocument();
    expect(refresh).not.toHaveAttribute("aria-describedby");
    expect(refresh.querySelector('[data-slot="item-description"]')).not.toBeInTheDocument();
    expect(refresh).toHaveTextContent(/(?:⌘|Ctrl) R/u);
    expect(input).toHaveAccessibleDescription(
      "Use Up and Down Arrow to navigate results, Enter to run the active command, and Escape to close the command palette.",
    );
    expect(within(dialog).getByRole("status")).toHaveTextContent(/\d+ results/u);
    expect(input).toHaveAttribute("aria-controls", results.id);
    await waitFor(() => expect(input).toHaveAttribute("aria-activedescendant", refresh.id));
    expect(refresh).toHaveAttribute("aria-selected", "true");

    await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}");
    const testConnection = paletteResults.getByRole("option", {
      name: "Test Active Connection",
    });
    expect(testConnection).toHaveAccessibleDescription(
      "Tests saved settings; unsaved edits are excluded.",
    );
    const testDescription = within(testConnection).getByText(
      "Tests saved settings; unsaved edits are excluded.",
    );
    expect(testDescription).toHaveClass("line-clamp-1");
    expect(testDescription).not.toHaveClass("sr-only");
    await waitFor(() => expect(input).toHaveAttribute("aria-activedescendant", testConnection.id));
    expect(testConnection).toHaveAttribute("aria-selected", "true");

    await user.keyboard("{Enter}");

    await waitFor(() => expect(api.testConnection).toHaveBeenCalledWith(connectionId));
    const editor = await screen.findByRole("dialog", { name: "Edit Connection" });
    await waitFor(() =>
      expect(within(editor).getByRole("button", { name: "Test connection" })).toHaveFocus(),
    );
  });

  it("jumps command palette results with Home and End", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    await user.keyboard("{Control>}k{/Control}");
    const input = await screen.findByRole("combobox", { name: "Command palette" });
    const results = screen.getByRole("listbox", { name: "Command results" });
    const paletteOptions = within(results).getAllByRole("option");
    expect(paletteOptions.length).toBeGreaterThan(1);
    const firstResult = paletteOptions[0]!;
    const lastResult = paletteOptions[paletteOptions.length - 1]!;

    await user.keyboard("{End}");

    await waitFor(() => expect(input).toHaveAttribute("aria-activedescendant", lastResult.id));
    expect(lastResult).toHaveAttribute("aria-selected", "true");

    await user.keyboard("{Home}");

    await waitFor(() => expect(input).toHaveAttribute("aria-activedescendant", firstResult.id));
    expect(firstResult).toHaveAttribute("aria-selected", "true");

    await user.keyboard("{ArrowUp}");

    await waitFor(() => expect(input).toHaveAttribute("aria-activedescendant", lastResult.id));
    expect(lastResult).toHaveAttribute("aria-selected", "true");
  });

  it("resets the active result when the query changes without moving focus", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    await user.keyboard("{Control>}k{/Control}");
    const input = await screen.findByRole("combobox", { name: "Command palette" });
    await user.type(input, "active");
    const results = screen.getByRole("listbox", { name: "Command results" });

    await user.keyboard("{ArrowDown}");
    const testConnection = within(results).getByRole("option", {
      name: "Test Active Connection",
    });
    await waitFor(() => expect(input).toHaveAttribute("aria-activedescendant", testConnection.id));

    await user.type(input, " connection");
    const editConnection = within(results).getByRole("option", {
      name: "Edit Active Connection",
    });

    await waitFor(() => expect(editConnection).toHaveAttribute("aria-selected", "true"));
    expect(input).toHaveAttribute("aria-activedescendant", editConnection.id);
    expect(input).toHaveFocus();
  });

  it("keeps command palette keyboard handling safe when no commands match", async () => {
    await renderWithMockApi({
      state: {
        bucket: undefined,
        loaded: false,
      },
    });
    const user = userEvent.setup();

    await user.keyboard("{Control>}k{/Control}");
    const input = await screen.findByRole("combobox", { name: "Command palette" });
    await user.type(input, "zzzzzz");
    const paletteResults = within(screen.getByRole("listbox", { name: "Command results" }));

    const emptyState = paletteResults
      .getByText("No commands match “zzzzzz”.")
      .closest('[data-slot="command-empty"]');
    expect(emptyState).toHaveAttribute("aria-live", "polite");
    expect(emptyState).toHaveTextContent("No commands match “zzzzzz”.");
    expect(paletteResults.queryAllByRole("option")).toHaveLength(0);
    expect(input).not.toHaveAttribute("aria-activedescendant");
    expect(screen.getByText("0 results").closest("output")).toHaveAttribute("aria-live", "off");

    await user.keyboard("{ArrowDown}{ArrowUp}{Enter}");

    expect(input).toHaveFocus();
    expect(emptyState).toHaveTextContent("No commands match “zzzzzz”.");

    await user.clear(input);
    const refresh = await paletteResults.findByRole("option", { name: "Refresh" });

    await waitFor(() => expect(input).toHaveAttribute("aria-activedescendant", refresh.id));
    expect(refresh).toHaveAttribute("aria-selected", "true");
    expect(input).toHaveFocus();
    expect(screen.getByText(/\d+ results/u).closest("output")).toHaveAttribute(
      "aria-live",
      "polite",
    );
  });

  it("closes the command palette with Escape", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    const opener = await screen.findByLabelText("New connection");
    opener.focus();

    await user.keyboard("{Control>}k{/Control}");
    const input = await screen.findByRole("combobox", { name: "Command palette" });
    await waitFor(() => expect(input).toHaveFocus());

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("combobox", { name: "Command palette" })).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it("closes the command palette when the backdrop is pressed", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    const opener = await screen.findByLabelText("New connection");
    opener.focus();

    await user.keyboard("{Control>}k{/Control}");
    await screen.findByRole("dialog", { name: "Command palette" });
    const backdrop = document.querySelector("[data-slot='dialog-overlay']");
    expect(backdrop).toBeInstanceOf(HTMLElement);

    await user.click(backdrop as HTMLElement);

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Command palette" })).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(opener).toHaveFocus());
  });
});
