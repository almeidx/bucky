import { describe, expect, it } from "vitest";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import {
  isSameRenameDialogScope,
  renameDialogWithFieldValue,
  updateRenameDialogField,
} from "./renameDialogFieldState.js";
import { renameDialog, renameObjectRow } from "./renameDialogStateTestFixtures.js";

describe("renameDialogFieldState", () => {
  it("updates matching rename dialogs through the dialog setter", () => {
    let current: DialogState = renameDialog();

    updateRenameDialogField(
      setDialog(
        () => current,
        (next) => (current = next),
      ),
      current,
      "typed",
      "source",
    );

    expect(current).toMatchObject({ typed: "source" });
  });

  it("ignores stale rename dialog updates outside the original scope", () => {
    const expected = renameDialog();
    let current: DialogState = renameDialog({
      rows: [{ ...renameObjectRow, key: "docs/other.txt" }],
      typed: "unchanged",
    });

    updateRenameDialogField(
      setDialog(
        () => current,
        (next) => (current = next),
      ),
      expected,
      "typed",
      "source",
    );

    expect(current).toMatchObject({ typed: "unchanged" });
  });

  it("keeps batch rename dialogs from receiving single-object names", () => {
    const dialog = renameDialog({ singleObjectName: undefined });

    expect(renameDialogWithFieldValue(dialog, "singleObjectName", "ignored.txt")).toBe(dialog);
  });

  it("matches rename scope by source, rows, operation, and typed target", () => {
    const dialog = renameDialog({ typedTarget: "prefix", typedValue: "docs/" });

    expect(isSameRenameDialogScope(dialog, dialog)).toBe(true);
    expect(isSameRenameDialogScope(renameDialog({ operation: "copy" }), dialog)).toBe(false);
    expect(isSameRenameDialogScope(renameDialog({ typedTarget: "bucket" }), dialog)).toBe(false);
  });
});

function setDialog(read: () => DialogState, assign: (next: DialogState) => void) {
  return (update: DialogStateUpdater): void => {
    assign(typeof update === "function" ? update(read()) : update);
  };
}
