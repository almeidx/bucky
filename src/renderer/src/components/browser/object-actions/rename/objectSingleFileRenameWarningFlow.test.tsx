/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { connectionId, installAppTestHooks } from "../../../../test/appTestHarness.js";
import {
  clearRenameMocks,
  findObjectList,
  openRenameFileDialogWithF2,
  renderSingleFileRenameRows,
  selectSourceRow,
  sourceObjectRow,
  typeRenameTarget,
} from "./objectSingleFileRenameFlowTestHelpers.js";

describe("single-file object rename warning flow", () => {
  installAppTestHooks();

  it("warns before single-file renames with overwrite conflict policy", async () => {
    const { api } = await renderSingleFileRenameRows([sourceObjectRow()]);
    const user = userEvent.setup();

    const objectList = await findObjectList();
    await selectSourceRow(user, objectList);
    clearRenameMocks(api);

    const dialog = await openRenameFileDialogWithF2(user);
    const nameInput = within(dialog).getByLabelText("New file name");
    await typeRenameTarget(user, dialog, "schema.json");
    await user.selectOptions(within(dialog).getByLabelText("Remote conflict policy"), "overwrite");

    const warning = within(dialog)
      .getByText(/Overwrite policy may replace this object/u)
      .closest('[data-slot="alert"]');
    expect(warning).toBeInstanceOf(HTMLElement);
    expect(warning).toHaveAttribute("role", "alert");
    expect(within(warning as HTMLElement).getByText("api/schema.json")).toBeInTheDocument();

    await user.click(nameInput);
    await user.keyboard("{Enter}");

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          remoteConflictPolicy: "overwrite",
          items: [
            expect.objectContaining({
              sourceKey: "api/meta.json",
              destinationKey: "api/schema.json",
            }),
          ],
        }),
      ),
    );
    expect(api.startRename).toHaveBeenCalledTimes(1);
  });
});
