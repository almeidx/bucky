import { describe, expect, it } from "vitest";
import { renameDialog, renameObjectRow } from "./renameDialogStateTestFixtures.js";
import { renameDialogFormValues, renameDialogWithFormValues } from "./useRenameDialogForm.js";

describe("useRenameDialogForm helpers", () => {
  it("projects rename dialog fields into form defaults", () => {
    expect(renameDialogFormValues(renameDialog())).toEqual({
      destinationBucket: "source-bucket",
      destinationPrefix: "docs/",
      remoteConflictPolicy: "cancel",
      singleObjectName: "renamed.txt",
      typed: "",
    });
  });

  it("projects form values back onto a single-object rename dialog", () => {
    const dialog = renameDialog();

    expect(
      renameDialogWithFormValues(dialog, {
        destinationBucket: "archive",
        destinationPrefix: "reports/",
        remoteConflictPolicy: "overwrite",
        singleObjectName: "report-final.txt",
        typed: "source-bucket",
      }),
    ).toEqual({
      ...dialog,
      destinationBucket: "archive",
      destinationPrefix: "reports/",
      remoteConflictPolicy: "overwrite",
      singleObjectName: "report-final.txt",
      typed: "source-bucket",
    });
  });

  it("preserves batch rename dialogs without a single-object name", () => {
    const dialog = renameDialog({
      rows: [
        renameObjectRow,
        { ...renameObjectRow, id: "object:docs/other.txt", key: "docs/other.txt" },
      ],
      singleObjectName: undefined,
    });

    expect(
      renameDialogWithFormValues(dialog, {
        destinationBucket: "archive",
        destinationPrefix: "reports/",
        remoteConflictPolicy: "skip",
        singleObjectName: "ignored.txt",
        typed: "source-bucket",
      }),
    ).toEqual({
      ...dialog,
      destinationBucket: "archive",
      destinationPrefix: "reports/",
      remoteConflictPolicy: "skip",
      singleObjectName: undefined,
      typed: "source-bucket",
    });
  });
});
