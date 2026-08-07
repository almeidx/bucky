/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  installAppTestHooks,
  renderWithMockApi,
  selectManifest,
} from "../../../test/appTestHarness.js";
import { manifestTableRow } from "./objectListSelectionFlowTestHelpers.js";

describe("object list selection Escape flow", () => {
  installAppTestHooks();

  it("clears the selected file rows with Escape", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);
    vi.mocked(api.updateTab).mockClear();

    fireEvent.keyDown(window, { key: "Escape" });

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: [], selectedRowIds: [] }),
      ),
    );
    expect(api.updateTab).toHaveBeenCalledOnce();
    await waitFor(() =>
      expect(screen.getByLabelText("Browser status")).toHaveTextContent("No selection"),
    );
    expect(screen.queryByRole("heading", { name: "manifest.json" })).not.toBeInTheDocument();
    expect(manifestTableRow()).toHaveAttribute("aria-selected", "false");
  });

  it("clears object selection with Escape", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    expect(screen.getByText("1 selected")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "manifest.json" })).toBeInTheDocument();
    expect(manifestTableRow()).toHaveAttribute("aria-selected", "true");

    vi.mocked(api.updateTab).mockClear();
    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: [],
          selectedRowIds: [],
        }),
      ),
    );
    expect(api.updateTab).toHaveBeenCalledOnce();
    expect(screen.getByText("No selection")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "manifest.json" })).not.toBeInTheDocument();
    expect(manifestTableRow()).toHaveAttribute("aria-selected", "false");
  });

  it("leaves object list state untouched when Escape has no selected rows", async () => {
    const { api } = await renderWithMockApi();
    await screen.findByText("manifest.json");
    const objectList = screen.getByLabelText("Object list");
    objectList.focus();
    vi.mocked(api.updateTab).mockClear();

    fireEvent.keyDown(objectList, { key: "Escape" });

    expect(api.updateTab).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Browser status")).toHaveTextContent("No selection");
    expect(manifestTableRow()).toHaveAttribute("aria-selected", "false");
  });
});
