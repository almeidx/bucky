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
import {
  manifestTableRow,
  stateStoreUnavailableMessage,
} from "./objectListSelectionPersistenceFlowTestHelpers.js";

describe("object list selection clear persistence flow", () => {
  installAppTestHooks();

  it("keeps selected rows visible when Escape selection cleanup fails", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error(stateStoreUnavailableMessage));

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
    expect(
      await screen.findByText("Selection clear failed: State store unavailable."),
    ).toBeInTheDocument();
    expect(screen.getByText("1 selected")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "manifest.json" })).toBeInTheDocument();
    expect(manifestTableRow()).toHaveAttribute("aria-selected", "true");
    expect(api.headObject).not.toHaveBeenCalled();
  });

  it("clears a focused-but-unselected row with Escape after selection persistence fails", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    const objectList = screen.getByLabelText("Object list");
    const manifestRow = manifestTableRow();
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error(stateStoreUnavailableMessage));

    await user.click(screen.getByRole("rowheader", { name: "manifest.json" }));

    await screen.findByText("Selection update failed: State store unavailable.");
    const manifestCell = manifestRow.querySelector('[aria-colindex="1"]');
    expect(manifestCell).toBeInstanceOf(HTMLTableCellElement);
    expect(objectList).toHaveAttribute("aria-activedescendant", manifestCell?.id);
    expect(manifestRow).toHaveAttribute("aria-selected", "false");
    expect(screen.getByLabelText("Browser status")).toHaveTextContent("No selection");
    expect(api.updateTab).toHaveBeenCalledOnce();

    fireEvent.keyDown(objectList, { key: "Escape" });

    await waitFor(() =>
      expect(objectList).toHaveAttribute("aria-activedescendant", manifestCell?.id),
    );
    expect(manifestCell).toHaveAttribute("data-active-cell", "true");
    expect(api.updateTab).toHaveBeenCalledOnce();
    expect(screen.getByLabelText("Browser status")).toHaveTextContent("No selection");
    expect(
      screen.queryByText(`Selection clear failed: ${stateStoreUnavailableMessage}`),
    ).not.toBeInTheDocument();
  });
});
