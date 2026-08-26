/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../../preload/api.js";
import {
  connectionId,
  installAppTestHooks,
  makeOperationReport,
} from "../../../../test/appTestHarness.js";
import { getDialogState, setDialog } from "../../../../state/dialogStore.js";
import { buildObjectRenameDialogState } from "./objectRenameDialogState.js";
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
      "S3 renames copy to the new key, then delete the original.",
    );
    expect(within(dialog).getByText("Current key → new key")).toBeInTheDocument();
    expect(within(dialog).getAllByText("api/meta.json")).toHaveLength(2);
    expect(within(dialog).queryByLabelText("Destination bucket")).not.toBeInTheDocument();
    expect(within(dialog).queryByLabelText("Destination prefix")).not.toBeInTheDocument();

    const nameInput = within(dialog).getByLabelText("New name");
    const conflictPolicy = within(dialog).getByRole("group", {
      name: "If the new key exists",
    });
    const cancelRename = within(conflictPolicy).getByRole("button", { name: "Cancel rename" });

    expect(within(dialog).getByText("New name", { selector: "label" })).toHaveAttribute(
      "for",
      "single-object-rename-name",
    );
    await waitFor(() => expect(nameInput).toHaveFocus());
    expect(within(dialog).getByRole("button", { name: "Cancel" })).not.toHaveFocus();
    expect(nameInput).toHaveValue("meta.json");
    expect(cancelRename).toHaveAttribute("aria-pressed", "true");
    expect(
      within(conflictPolicy).queryByRole("button", { name: /skip/iu }),
    ).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText("Rename file")).toBeDisabled();

    await typeRenameTarget(user, dialog, "schema.json");
    expect(within(dialog).getByText("api/schema.json")).toBeInTheDocument();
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
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(within(objectList).getByRole("rowheader", { name: "meta.json" })).toBeInTheDocument();
    expect(
      within(objectList).queryByRole("rowheader", { name: "schema.json" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText("Rename queued. Refresh after it finishes to update this list."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: renameFileDialogName })).not.toBeInTheDocument();
    await waitFor(() => expect(objectList).toHaveFocus());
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
    await user.click(within(dialog).getByRole("button", { name: "Replace existing" }));

    const warning = within(dialog).getByRole("alert");
    expect(warning).toBeInstanceOf(HTMLElement);
    expect(warning).toHaveAttribute("role", "alert");
    expect(warning).toHaveTextContent("Existing object may be replaced");
    expect(warning).toHaveTextContent("Overwrite replaces any object already at the new key.");
    expect(within(warning).queryByText("api/schema.json")).not.toBeInTheDocument();
    expect(within(dialog).getByText("api/schema.json")).toBeInTheDocument();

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

  it("rejects invalid leaf names in the form and submit guard", async () => {
    const { api } = await renderSingleFileRenameRows([sourceObjectRow()]);
    const user = userEvent.setup();
    const objectList = await findObjectList();
    await selectSourceRow(user, objectList);
    clearRenameMocks(api);

    const dialog = await openRenameFileDialogWithF2(user);
    await typeRenameTarget(user, dialog, " meta.json ");

    const nameInput = within(dialog).getByLabelText("New name");
    expect(nameInput).toHaveAttribute("aria-invalid", "true");
    expect(
      within(dialog).getByText("Names cannot start or end with whitespace."),
    ).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Rename file")).toBeDisabled();
    await user.keyboard("{Enter}");
    expect(api.startRename).not.toHaveBeenCalled();
  });

  it("freezes the complete form and keeps focus in the dialog for one pending attempt", async () => {
    const renameStart = Promise.withResolvers<ReturnType<typeof makeOperationReport>>();
    const startRename = vi.fn<BuckyApi["startRename"]>(() => renameStart.promise);
    const { api } = await renderSingleFileRenameRows([sourceObjectRow()], { startRename });
    const user = userEvent.setup();
    const objectList = await findObjectList();
    await selectSourceRow(user, objectList);
    clearRenameMocks(api);

    const dialog = await openRenameFileDialogWithF2(user);
    await typeRenameTarget(user, dialog, "schema.json");
    await submitRenameFile(user, dialog);

    const form = within(dialog).getByLabelText("Renaming file").closest("form");
    expect(form).toHaveAttribute("aria-busy", "true");
    expect(within(dialog).getByLabelText("New name")).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Cancel rename" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Replace existing" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(within(dialog).getByLabelText("Renaming file")).toBeDisabled();
    expect(within(dialog).getByRole("heading", { name: "Rename File" })).toHaveFocus();
    expect(document.body).not.toHaveFocus();
    expect(startRename).toHaveBeenCalledOnce();

    renameStart.resolve(makeOperationReport("op_rename", "rename"));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(startRename).toHaveBeenCalledOnce();
  });

  it("gives a replacement dialog independent pending state and focus", async () => {
    const renameStart = Promise.withResolvers<ReturnType<typeof makeOperationReport>>();
    const startRename = vi.fn<BuckyApi["startRename"]>(() => renameStart.promise);
    const { api } = await renderSingleFileRenameRows([sourceObjectRow()], { startRename });
    const user = userEvent.setup();
    const objectList = await findObjectList();
    await selectSourceRow(user, objectList);
    clearRenameMocks(api);

    const firstDialog = await openRenameFileDialogWithF2(user);
    await typeRenameTarget(user, firstDialog, "schema.json");
    await submitRenameFile(user, firstDialog);

    const pendingDialog = getDialogState();
    if (pendingDialog.kind !== "rename") {
      throw new Error("Expected a pending rename dialog.");
    }
    const replacement = buildObjectRenameDialogState({
      mode: "single-object",
      rows: pendingDialog.rows,
      source: pendingDialog.source,
    });
    if (!replacement) {
      throw new Error("Expected a replacement rename dialog.");
    }
    act(() => setDialog({ ...replacement, singleObjectName: "replacement.json" }));

    const replacementDialog = await screen.findByRole("dialog", { name: renameFileDialogName });
    const replacementInput = within(replacementDialog).getByLabelText("New name");
    expect(replacementInput).toBeEnabled();
    expect(replacementInput).toHaveValue("replacement.json");
    await waitFor(() => expect(replacementInput).toHaveFocus());

    renameStart.reject(new Error("Older attempt failed."));
    await screen.findByText(/Older attempt failed\./u);
    expect(replacementDialog).toBeInTheDocument();
    expect(within(replacementDialog).queryByText("Older attempt failed.")).not.toBeInTheDocument();
  });
});
