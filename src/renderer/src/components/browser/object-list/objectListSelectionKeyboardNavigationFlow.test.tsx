/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  connectionId,
  installAppTestHooks,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";
import {
  objectListCell,
  objectListRow,
  renderFocusedObjectList,
} from "./objectListSelectionKeyboardFlowTestHelpers.js";

describe("object list selection keyboard navigation flow", () => {
  installAppTestHooks();

  it("supports keyboard row navigation and range selection in the object list", async () => {
    const { api, objectList, user } = await renderFocusedObjectList();
    expect(objectList).toHaveFocus();
    const configsRow = objectListRow(objectList, "configs");
    await waitFor(() =>
      expect(objectList).toHaveAttribute("aria-activedescendant", objectListCell(configsRow).id),
    );
    expect(configsRow).toHaveAttribute("data-active-row", "true");
    expect(objectListCell(configsRow)).toHaveAttribute("data-active-cell", "true");
    expect(configsRow).toHaveAttribute("aria-selected", "false");

    await user.keyboard("{ArrowDown}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["configs/"],
          selectedRowIds: ["prefix:configs/"],
        }),
      ),
    );
    expect(configsRow).toHaveAttribute("aria-rowindex", "2");
    expect(configsRow).toHaveAttribute("aria-selected", "true");
    expect(within(configsRow).getByRole("gridcell", { name: "Prefix" })).toHaveAttribute(
      "aria-colindex",
      "2",
    );
    expect(objectList).toHaveAttribute("aria-activedescendant", objectListCell(configsRow).id);
    expect(await screen.findByRole("heading", { name: "configs/" })).toBeInTheDocument();

    await user.keyboard("{ArrowDown}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["manifest.json"],
          selectedRowIds: ["object:manifest.json"],
        }),
      ),
    );
    const manifestRow = objectListRow(objectList, "manifest.json");
    expect(manifestRow).toHaveAttribute("aria-rowindex", "3");
    expect(manifestRow).toHaveAttribute("aria-selected", "true");
    expect(objectList).toHaveAttribute("aria-activedescendant", objectListCell(manifestRow).id);
    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        false,
      ),
    );
    expect(await screen.findByRole("heading", { name: "manifest.json" })).toBeInTheDocument();

    await user.keyboard("{Shift>}{ArrowDown}{/Shift}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["manifest.json", "README.md"],
          selectedRowIds: ["object:manifest.json", "object:README.md"],
        }),
      ),
    );
    expect(await screen.findByRole("heading", { name: "2 selected" })).toBeInTheDocument();
    const announcedSelection = within(screen.getByLabelText("Browser status")).getByText(
      "2 selected",
    );
    expect(announcedSelection).toHaveAttribute("aria-atomic", "true");
    expect(announcedSelection).toHaveAttribute("aria-live", "polite");
    expect(screen.getByText("2 objects")).toBeInTheDocument();
    expect(api.headObject).toHaveBeenCalledTimes(1);
  });

  it("starts keyboard range selection from the first row when Shift-arrow has no anchor", async () => {
    const { api, objectList, user } = await renderFocusedObjectList();

    await user.keyboard("{Shift>}{ArrowDown}{/Shift}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["configs/"],
          selectedRowIds: ["prefix:configs/"],
        }),
      ),
    );
    const configsRow = objectListRow(objectList, "configs");
    expect(objectList).toHaveAttribute("aria-activedescendant", objectListCell(configsRow).id);
    expect(configsRow).toHaveAttribute("aria-selected", "true");
    expect(api.headObject).not.toHaveBeenCalled();
  });

  it("continues keyboard navigation after a pointer selects a row", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const objectList = await screen.findByRole("grid", { name: "Object list" });

    await user.click(within(objectList).getByRole("rowheader", { name: "manifest.json" }));
    expect(objectList).toHaveFocus();

    await user.keyboard("{ArrowDown}");
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["README.md"],
          selectedRowIds: ["object:README.md"],
        }),
      ),
    );
  });

  it("supports first, last, and viewport-page keyboard jumps", async () => {
    const { objectList, user } = await renderFocusedObjectList();
    const configsRow = objectListRow(objectList, "configs");
    const readmeRow = objectListRow(objectList, "README.md");

    await user.keyboard("{End}");
    await waitFor(() =>
      expect(objectList).toHaveAttribute("aria-activedescendant", objectListCell(readmeRow).id),
    );

    await user.keyboard("{Home}");
    await waitFor(() =>
      expect(objectList).toHaveAttribute("aria-activedescendant", objectListCell(configsRow).id),
    );

    await user.keyboard("{PageDown}");
    await waitFor(() =>
      expect(objectList).toHaveAttribute("aria-activedescendant", objectListCell(readmeRow).id),
    );

    await user.keyboard("{PageUp}");
    await waitFor(() =>
      expect(objectList).toHaveAttribute("aria-activedescendant", objectListCell(configsRow).id),
    );
  });

  it("moves between visible cells without changing selection and preserves the column by row", async () => {
    const { api, objectList, user } = await renderFocusedObjectList();
    const configsRow = objectListRow(objectList, "configs");
    const configsNameCell = objectListCell(configsRow);
    const configsTypeCell = objectListCell(configsRow, 2);

    await waitFor(() =>
      expect(objectList).toHaveAttribute("aria-activedescendant", configsNameCell.id),
    );
    await user.keyboard("{ArrowRight}");

    expect(objectList).toHaveAttribute("aria-activedescendant", configsTypeCell.id);
    expect(configsTypeCell).toHaveAttribute("data-active-cell", "true");
    expect(configsRow).toHaveAttribute("aria-selected", "false");
    expect(api.updateTab).not.toHaveBeenCalled();

    await user.keyboard("{ArrowDown}");
    await waitFor(() =>
      expect(objectList).toHaveAttribute("aria-activedescendant", configsTypeCell.id),
    );
    await user.keyboard("{ArrowDown}");

    const manifestRow = objectListRow(objectList, "manifest.json");
    await waitFor(() =>
      expect(objectList).toHaveAttribute(
        "aria-activedescendant",
        objectListCell(manifestRow, 2).id,
      ),
    );

    await user.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
    expect(objectList).toHaveAttribute("aria-activedescendant", objectListCell(manifestRow, 4).id);

    await user.keyboard("{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}");
    expect(objectList).toHaveAttribute("aria-activedescendant", objectListCell(manifestRow).id);
  });

  it("keeps arrow keys on sort controls outside the row-navigation grid", async () => {
    const { api, objectList, user } = await renderFocusedObjectList();
    const sortButton = screen.getByRole("button", { name: "Sort by name" });
    expect(objectList).not.toContainElement(sortButton);
    sortButton.focus();
    expect(sortButton).toHaveFocus();

    await user.keyboard("{ArrowDown}");

    expect(sortButton).toHaveFocus();
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(objectList).not.toHaveAttribute("aria-activedescendant");
  });
});
