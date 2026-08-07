/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { connectionId, installAppTestHooks } from "../../../../test/appTestHarness.js";
import {
  clearRenameMocks,
  destinationObjectRow,
  findObjectList,
  openRenameFileDialogWithF2,
  renameFileDialogName,
  renderSingleFileRenameRows,
  selectSourceRow,
  sourceObjectRow,
  submitRenameFile,
  typeRenameTarget,
} from "./objectSingleFileRenameFlowTestHelpers.js";

describe("optimistic rename loaded destination flow", () => {
  installAppTestHooks();

  it("does not optimistically replace a single-file rename when the destination is loaded", async () => {
    const sourceRow = sourceObjectRow();
    const destinationRow = destinationObjectRow();
    const { api } = await renderSingleFileRenameRows([sourceRow, destinationRow]);
    const user = userEvent.setup();

    const objectList = await findObjectList();
    await selectSourceRow(user, objectList);
    clearRenameMocks(api);

    const dialog = await openRenameFileDialogWithF2(user);
    await typeRenameTarget(user, dialog, "schema.json");
    await submitRenameFile(user, dialog);

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          remoteConflictPolicy: "cancel",
          items: [
            expect.objectContaining({
              sourceKey: "api/meta.json",
              destinationKey: "api/schema.json",
            }),
          ],
        }),
      ),
    );
    expect(within(objectList).getByRole("rowheader", { name: "meta.json" })).toBeInTheDocument();
    expect(within(objectList).getByRole("rowheader", { name: "schema.json" })).toBeInTheDocument();
    expect(screen.getByText("Rename queued; destination already loaded.")).toBeInTheDocument();
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: renameFileDialogName })).not.toBeInTheDocument();
  });

  it("optimistically replaces a loaded destination for overwrite single-file renames", async () => {
    const sourceRow = sourceObjectRow();
    const destinationRow = destinationObjectRow();
    const { api } = await renderSingleFileRenameRows([sourceRow, destinationRow]);
    const user = userEvent.setup();

    const objectList = await findObjectList();
    await selectSourceRow(user, objectList);
    clearRenameMocks(api);

    const dialog = await openRenameFileDialogWithF2(user);
    await typeRenameTarget(user, dialog, "schema.json");
    await user.selectOptions(within(dialog).getByLabelText("Remote conflict policy"), "overwrite");
    await submitRenameFile(user, dialog);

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
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["api/schema.json"],
          selectedRowIds: ["object:api/schema.json"],
        }),
      ),
    );
    expect(within(objectList).getAllByRole("rowheader", { name: "schema.json" })).toHaveLength(1);
    expect(
      within(objectList).queryByRole("rowheader", { name: "meta.json" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Rename queued; updated loaded row.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: renameFileDialogName })).not.toBeInTheDocument();
  });
});
