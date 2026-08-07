/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks } from "../../../test/appTestHarness.js";
import {
  objectListCell,
  objectListRow,
  renderSnapshotBackedObjectList,
} from "./objectListSelectionKeyboardFlowTestHelpers.js";

describe("object list selection restored keyboard flow", () => {
  installAppTestHooks();

  it("opens the keyboard context menu from restored row selection", async () => {
    const { api, expectRowSelected, objectList, pushRestoredSelection, user } =
      await renderSnapshotBackedObjectList();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");

    pushRestoredSelection(["README.md"], ["object:README.md"]);
    await expectRowSelected("README.md");

    objectList.focus();
    fireEvent.keyDown(objectList, { key: "ContextMenu" });

    const menu = await screen.findByRole("menu", { name: "Selection actions" });
    await user.click(within(menu).getByRole("menuitem", { name: "Copy Keys" }));

    expect(api.updateTab).not.toHaveBeenCalled();
    expect(writeText).toHaveBeenLastCalledWith("README.md");
    await waitFor(() =>
      expect(screen.queryByRole("menu", { name: "Selection actions" })).not.toBeInTheDocument(),
    );
  });

  it("extends restored row selection from the restored row with Shift-arrow", async () => {
    const { api, expectRowSelected, objectList, pushRestoredSelection, user } =
      await renderSnapshotBackedObjectList();

    pushRestoredSelection(["manifest.json"], ["object:manifest.json"]);
    await expectRowSelected("manifest.json");

    objectList.focus();
    await user.keyboard("{Shift>}{ArrowDown}{/Shift}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["manifest.json", "README.md"],
          selectedRowIds: ["object:manifest.json", "object:README.md"],
        }),
      ),
    );
    expect(objectList).toHaveAttribute(
      "aria-activedescendant",
      objectListCell(objectListRow(objectList, "README.md")).id,
    );
  });
});
