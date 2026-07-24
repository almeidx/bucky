/* @vitest-environment jsdom */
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
import { renderFocusedObjectList } from "./objectListSelectionKeyboardFlowTestHelpers.js";

describe("object list selection keyboard navigation flow", () => {
  installAppTestHooks();

  it("supports keyboard row navigation and range selection in the object list", async () => {
    const { api, objectList, user } = await renderFocusedObjectList();
    expect(objectList).toHaveFocus();

    await user.keyboard("{ArrowDown}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["configs/"],
          selectedRowIds: ["prefix:configs/"],
        }),
      ),
    );
    const configsRow = within(objectList).getByRole("rowheader", { name: "configs" }).closest("tr");
    expect(configsRow).toHaveAttribute("aria-rowindex", "2");
    expect(configsRow).toHaveAttribute("aria-selected", "true");
    expect(within(configsRow as HTMLElement).getByRole("cell", { name: "Prefix" })).toHaveAttribute(
      "aria-colindex",
      "2",
    );
    expect(objectList).toHaveAttribute("aria-activedescendant", configsRow?.id);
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
    const manifestRow = within(objectList)
      .getByRole("rowheader", { name: "manifest.json" })
      .closest("tr");
    expect(manifestRow).toHaveAttribute("aria-rowindex", "3");
    expect(manifestRow).toHaveAttribute("aria-selected", "true");
    expect(objectList).toHaveAttribute("aria-activedescendant", manifestRow?.id);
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
    const configsRow = within(objectList).getByRole("rowheader", { name: "configs" }).closest("tr");
    expect(objectList).toHaveAttribute("aria-activedescendant", configsRow?.id);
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

  it("does not treat arrow keys from nested header controls as row navigation", async () => {
    const { api, objectList, user } = await renderFocusedObjectList();
    const sortButton = within(objectList).getByRole("button", { name: "Sort by name" });
    sortButton.focus();
    expect(sortButton).toHaveFocus();

    await user.keyboard("{ArrowDown}");

    expect(sortButton).toHaveFocus();
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(objectList).not.toHaveAttribute("aria-activedescendant");
  });
});
