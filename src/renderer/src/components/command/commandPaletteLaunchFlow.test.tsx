/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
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
});
