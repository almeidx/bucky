/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { AppState } from "../../../../../shared/types.js";
import {
  deferred,
  installAppTestHooks,
  makeState,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";

describe("object list filter loaded rows flow", () => {
  installAppTestHooks();

  it("filters immediately and persists only the final draft after the debounce", async () => {
    const { api } = await renderWithMockApi();
    await screen.findByText("manifest.json");

    expect(screen.queryByPlaceholderText("Search current bucket")).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Filter current bucket")).not.toBeInTheDocument();
    expect(screen.getAllByPlaceholderText("Filter loaded rows")).toHaveLength(1);
    expect(screen.getByLabelText("Filter loaded rows")).toBe(
      screen.getByLabelText("Toolbar filter loaded rows"),
    );

    const filterInput = screen.getByLabelText("Toolbar filter loaded rows");
    const filterUpdate = deferred<AppState>();
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => filterUpdate.promise);
    vi.useFakeTimers();
    try {
      fireEvent.change(filterInput, { target: { value: "r" } });

      expect(filterInput).toHaveValue("r");
      expect(screen.getByText("README.md")).toBeInTheDocument();
      expect(screen.queryByText("manifest.json")).not.toBeInTheDocument();
      expect(screen.queryByText("configs")).not.toBeInTheDocument();
      expect(api.updateTab).not.toHaveBeenCalled();

      for (const value of ["re", "rea", "read", "readm"]) {
        fireEvent.change(filterInput, { target: { value } });
      }

      expect(filterInput).toHaveValue("readm");
      expect(api.updateTab).not.toHaveBeenCalled();

      await act(async () => vi.advanceTimersByTimeAsync(200));

      expect(api.updateTab).toHaveBeenCalledTimes(1);
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ filterText: "readm" }),
      );
      expect(filterInput).toHaveValue("readm");

      await act(async () => {
        filterUpdate.resolve(makeState({ filterText: "readm" }));
        await filterUpdate.promise;
      });

      expect(filterInput).toHaveValue("readm");
    } finally {
      vi.useRealTimers();
    }
  });

  it("flushes a pending filter draft on unmount", async () => {
    const { api } = await renderWithMockApi();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.useFakeTimers();
    try {
      fireEvent.change(screen.getByLabelText("Toolbar filter loaded rows"), {
        target: { value: "pending" },
      });

      expect(api.updateTab).not.toHaveBeenCalled();

      act(() => cleanup());

      expect(api.updateTab).toHaveBeenCalledTimes(1);
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({ filterText: "pending" }),
      );
    } finally {
      vi.useRealTimers();
    }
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
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(expect.objectContaining({ filterText: "" })),
    );
  });
});
