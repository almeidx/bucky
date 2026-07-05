/* @vitest-environment jsdom */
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
    const input = await screen.findByRole("textbox", { name: "Command palette" });
    const results = document.querySelector(".palette-results");
    expect(results).toBeInstanceOf(HTMLElement);
    const paletteResults = within(results as HTMLElement);
    const refresh = paletteResults.getByRole("button", { name: "Refresh" });
    expect(input).toHaveAttribute("aria-activedescendant", refresh.id);
    expect(refresh).toHaveAttribute("data-active", "true");

    await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}");
    const testConnection = paletteResults.getByRole("button", { name: "Test Active Connection" });
    await waitFor(() => expect(input).toHaveAttribute("aria-activedescendant", testConnection.id));
    expect(testConnection).toHaveAttribute("data-active", "true");

    await user.keyboard("{Enter}");

    await waitFor(() => expect(api.testConnection).toHaveBeenCalledWith(connectionId));
  });

  it("jumps command palette results with Home and End", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    await user.keyboard("{Control>}k{/Control}");
    const input = await screen.findByRole("textbox", { name: "Command palette" });
    const results = document.querySelector(".palette-results");
    expect(results).toBeInstanceOf(HTMLElement);
    const paletteButtons = within(results as HTMLElement).getAllByRole("button");
    expect(paletteButtons.length).toBeGreaterThan(1);
    const firstResult = paletteButtons[0]!;
    const lastResult = paletteButtons[paletteButtons.length - 1]!;

    await user.keyboard("{End}");

    await waitFor(() => expect(input).toHaveAttribute("aria-activedescendant", lastResult.id));
    expect(lastResult).toHaveAttribute("data-active", "true");

    await user.keyboard("{Home}");

    await waitFor(() => expect(input).toHaveAttribute("aria-activedescendant", firstResult.id));
    expect(firstResult).toHaveAttribute("data-active", "true");

    await user.keyboard("{ArrowUp}");

    await waitFor(() => expect(input).toHaveAttribute("aria-activedescendant", lastResult.id));
    expect(lastResult).toHaveAttribute("data-active", "true");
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
    const input = await screen.findByRole("textbox", { name: "Command palette" });
    await user.type(input, "zzzzzz");
    const results = document.querySelector(".palette-results");
    expect(results).toBeInstanceOf(HTMLElement);
    const paletteResults = within(results as HTMLElement);

    expect(paletteResults.getByRole("status")).toHaveTextContent("No matching commands");
    expect(paletteResults.queryAllByRole("button")).toHaveLength(0);
    expect(input).not.toHaveAttribute("aria-activedescendant");

    await user.keyboard("{ArrowDown}{ArrowUp}{Enter}");

    expect(input).toHaveFocus();
    expect(paletteResults.getByRole("status")).toHaveTextContent("No matching commands");
  });

  it("closes the command palette with Escape", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    await user.keyboard("{Control>}k{/Control}");
    expect(await screen.findByRole("textbox", { name: "Command palette" })).toHaveFocus();

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("textbox", { name: "Command palette" })).not.toBeInTheDocument(),
    );
  });
});
