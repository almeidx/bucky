/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../../test/appTestHarness.js";

describe("object list filter loaded rows flow", () => {
  installAppTestHooks();

  it("filters loaded rows through loaded-row scoped filter fields", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    expect(screen.queryByPlaceholderText("Search current bucket")).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Filter current bucket")).not.toBeInTheDocument();
    expect(screen.getAllByPlaceholderText("Filter loaded rows")).toHaveLength(1);
    expect(screen.getByLabelText("Filter loaded rows")).toBe(
      screen.getByLabelText("Toolbar filter loaded rows"),
    );

    await user.type(screen.getByLabelText("Toolbar filter loaded rows"), "readme");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ filterText: "readme" }),
      ),
    );
    expect(screen.getByText("README.md")).toBeInTheDocument();
    expect(screen.queryByText("manifest.json")).not.toBeInTheDocument();
    expect(screen.queryByText("configs")).not.toBeInTheDocument();
  });

  it("explains zero loaded-row matches and restores filter focus after clearing", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    const filterInput = screen.getByLabelText("Toolbar filter loaded rows");

    await user.type(filterInput, "missing");

    const emptyTitle = await screen.findByText("No matches in loaded rows");
    const emptyState = emptyTitle.closest<HTMLElement>('[data-slot="empty"]');
    expect(emptyState).not.toBeNull();
    expect(
      within(emptyState!).getByText(
        "Filtering applies only to loaded rows. Clear the filter to show the rows currently loaded.",
      ),
    ).toHaveAttribute("data-slot", "empty-description");

    const clearFilter = screen.getByRole("button", { name: "Clear loaded rows filter" });
    await user.click(clearFilter);

    await waitFor(() => expect(filterInput).toHaveValue(""));
    expect(filterInput).toHaveFocus();
    expect(
      screen.queryByRole("button", { name: "Clear loaded rows filter" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("manifest.json")).toBeInTheDocument();
    expect(api.updateTab).toHaveBeenLastCalledWith(expect.objectContaining({ filterText: "" }));
  });
});
