/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, makeState, renderWithMockApi } from "../../../test/appTestHarness.js";
import { objectTableRow } from "./objectListSelectionFlowTestHelpers.js";

describe("object list selection pointer flow", () => {
  installAppTestHooks();

  it("supports pointer range and toggle selection in the object list", async () => {
    const { api } = await renderWithMockApi();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.headObject).mockClear();
    const objectList = screen.getByLabelText("Object list");

    fireEvent.click(within(objectList).getByText("configs"));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["configs/"],
          selectedRowIds: ["prefix:configs/"],
        }),
      ),
    );

    fireEvent.click(within(objectList).getByText("README.md"), { shiftKey: true });

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["configs/", "manifest.json", "README.md"],
          selectedRowIds: ["prefix:configs/", "object:manifest.json", "object:README.md"],
        }),
      ),
    );
    expect(await screen.findByRole("heading", { name: "3 selected" })).toBeInTheDocument();
    expect(screen.getByText("2 objects")).toBeInTheDocument();
    expect(screen.getByText("1 prefix")).toBeInTheDocument();

    fireEvent.click(within(objectList).getByText("manifest.json"), { ctrlKey: true });

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["configs/", "README.md"],
          selectedRowIds: ["prefix:configs/", "object:README.md"],
        }),
      ),
    );
    expect(objectTableRow("manifest.json")).toHaveAttribute("aria-selected", "false");

    fireEvent.click(within(objectList).getByText("manifest.json"), { ctrlKey: true });

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["configs/", "README.md", "manifest.json"],
          selectedRowIds: ["prefix:configs/", "object:README.md", "object:manifest.json"],
        }),
      ),
    );
    expect(api.updateTab).toHaveBeenCalledTimes(4);
    expect(objectTableRow("manifest.json")).toHaveAttribute("aria-selected", "true");
    expect(api.headObject).not.toHaveBeenCalled();
  });

  it("drops stale restored row ids when pointer selection is updated", async () => {
    const state = makeState();
    state.tabs[0] = {
      ...state.tabs[0]!,
      selectedKeys: ["missing.json"],
      selectedRowIds: ["object:missing.json"],
    };
    const { api } = await renderWithMockApi({ appState: state });

    await screen.findByText("manifest.json");
    const objectList = screen.getByLabelText("Object list");
    vi.mocked(api.updateTab).mockClear();

    fireEvent.click(within(objectList).getByText("manifest.json"), { ctrlKey: true });

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["manifest.json"],
          selectedRowIds: ["object:manifest.json"],
        }),
      ),
    );
    expect(api.updateTab).toHaveBeenCalledOnce();
    expect(screen.getByLabelText("Browser status")).toHaveTextContent("1 selected");
  });
});
