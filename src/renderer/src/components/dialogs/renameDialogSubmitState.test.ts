import { describe, expect, it } from "vitest";
import { renameDialog, renameObjectRow } from "./renameDialogStateTestFixtures.js";
import { isRenameDisabled } from "./renameDialogSubmitState.js";

describe("renameDialogSubmitState", () => {
  it("disables unchanged or empty single-object rename submissions", () => {
    expect(
      isRenameDisabled(
        renameDialog({
          singleObjectName: "",
        }),
      ),
    ).toBe(true);
    expect(
      isRenameDisabled(
        renameDialog({
          singleObjectName: "report.txt",
        }),
      ),
    ).toBe(true);
    expect(
      isRenameDisabled(
        renameDialog({
          singleObjectName: "report.txt",
          destinationBucket: "other-bucket",
        }),
      ),
    ).toBe(false);
  });

  it("uses typed confirmation for multi-row rename dialogs", () => {
    const rows = [
      renameObjectRow,
      { ...renameObjectRow, id: "object:docs/other.txt", key: "docs/other.txt" },
    ];

    expect(
      isRenameDisabled(
        renameDialog({
          rows,
          singleObjectName: undefined,
          typedTarget: "bucket",
          typedValue: "source-bucket",
          typed: "wrong",
        }),
      ),
    ).toBe(true);
    expect(
      isRenameDisabled(
        renameDialog({
          rows,
          singleObjectName: undefined,
          typedTarget: "bucket",
          typedValue: "source-bucket",
          typed: "source-bucket",
        }),
      ),
    ).toBe(false);
  });
});
