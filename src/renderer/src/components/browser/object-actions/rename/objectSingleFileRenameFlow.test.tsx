/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { connectionId, installAppTestHooks } from "../../../../test/appTestHarness.js";
import {
  clearRenameMocks,
  findObjectList,
  openRenameFileDialogWithF2,
  renameFileDialogName,
  renderSingleFileRenameRows,
  selectSourceRow,
  sourceObjectRow,
  submitRenameFile,
  typeRenameTarget,
} from "./objectSingleFileRenameFlowTestHelpers.js";

describe("single-file object rename flow", () => {
  installAppTestHooks();

  it("returns keyboard focus to the object list when rename is canceled", async () => {
    await renderSingleFileRenameRows([sourceObjectRow()]);
    const user = userEvent.setup();
    const objectList = await findObjectList();
    await selectSourceRow(user, objectList);
    objectList.focus();

    const dialog = await openRenameFileDialogWithF2(user);
    await waitFor(() => expect(within(dialog).getByLabelText("New name")).toHaveFocus());

    await user.keyboard("{Escape}");

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await waitFor(() => expect(objectList).toHaveFocus());
  });

  it("opens a focused single-file rename flow from F2", async () => {
    const { api } = await renderSingleFileRenameRows([sourceObjectRow()]);
    const user = userEvent.setup();

    const objectList = await findObjectList();
    await selectSourceRow(user, objectList);
    clearRenameMocks(api);

    const dialog = await openRenameFileDialogWithF2(user);
    expect(within(dialog).getByRole("heading", { name: "Rename File" })).toBeInTheDocument();
    expect(dialog).toHaveAccessibleDescription(
      "Choose a new name and how to handle an existing object.",
    );
    expect(
      within(dialog).getByText("Choose a new name and how to handle an existing object."),
    ).toHaveClass("sr-only");
    expect(within(dialog).getByText("api/meta.json")).toBeInTheDocument();
    expect(within(dialog).getByText("api/")).toBeInTheDocument();
    expect(within(dialog).queryByLabelText("Destination bucket")).not.toBeInTheDocument();
    expect(within(dialog).queryByLabelText("Destination prefix")).not.toBeInTheDocument();

    const nameInput = within(dialog).getByLabelText("New name");
    const conflictPolicy = within(dialog).getByLabelText("Remote conflict policy");

    expect(within(dialog).getByText("New name", { selector: "label" })).toHaveAttribute(
      "for",
      "single-object-rename-name",
    );
    expect(
      within(dialog).getByText("Remote conflict policy", { selector: "label" }),
    ).toHaveAttribute("for", "single-object-rename-conflict-policy");
    await waitFor(() => expect(nameInput).toHaveFocus());
    expect(within(dialog).getByRole("button", { name: "Cancel" })).not.toHaveFocus();
    expect(nameInput).toHaveValue("meta.json");
    expect(conflictPolicy).toBeInstanceOf(HTMLSelectElement);
    expect(conflictPolicy).toHaveValue("cancel");
    expect(within(dialog).getByLabelText("Rename file")).toBeDisabled();

    await typeRenameTarget(user, dialog, "schema.json");
    await submitRenameFile(user, dialog);

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          operation: "move",
          sourceBucket: "example-backups",
          destinationBucket: "example-backups",
          destinationPrefix: "api/",
          remoteConflictPolicy: "cancel",
          items: [
            expect.objectContaining({
              sourceKey: "api/meta.json",
              destinationKey: "api/schema.json",
              deleteOriginalAfterCopy: true,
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
    expect(
      await within(objectList).findByRole("rowheader", { name: "schema.json" }),
    ).toBeInTheDocument();
    expect(
      within(objectList).queryByRole("rowheader", { name: "meta.json" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Rename queued; updated loaded row.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: renameFileDialogName })).not.toBeInTheDocument();
  });

  it("uses the visible file name when a single-file rename row is outside the current prefix", async () => {
    const row = sourceObjectRow({ key: "external/meta.json", prefix: "api/" });
    const { api } = await renderSingleFileRenameRows([row]);
    const user = userEvent.setup();

    const objectList = await findObjectList();
    await selectSourceRow(user, objectList);
    clearRenameMocks(api);

    const dialog = await openRenameFileDialogWithF2(user);
    const nameInput = within(dialog).getByLabelText("New name");

    expect(nameInput).toHaveValue("meta.json");

    await typeRenameTarget(user, dialog, "renamed.json");
    await submitRenameFile(user, dialog);

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          sourceBucket: "example-backups",
          destinationBucket: "example-backups",
          destinationPrefix: "api/",
          items: [
            expect.objectContaining({
              sourceKey: "external/meta.json",
              destinationKey: "api/renamed.json",
            }),
          ],
        }),
      ),
    );
  });

  it("warns before single-file renames with overwrite conflict policy", async () => {
    const { api } = await renderSingleFileRenameRows([sourceObjectRow()]);
    const user = userEvent.setup();

    const objectList = await findObjectList();
    await selectSourceRow(user, objectList);
    clearRenameMocks(api);

    const dialog = await openRenameFileDialogWithF2(user);
    const nameInput = within(dialog).getByLabelText("New name");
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
