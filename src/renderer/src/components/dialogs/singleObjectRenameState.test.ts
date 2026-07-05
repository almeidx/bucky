import { describe, expect, it } from "vitest";
import { SINGLE_COPY_LIMIT_BYTES } from "../../../../shared/constants.js";
import {
  renameDialog,
  renameObjectRow,
  renameDialogSource,
} from "./renameDialogStateTestFixtures.js";
import {
  singleObjectRenameDefaultName,
  singleObjectRenameDestinationKey,
  singleObjectRenamePlan,
  singleObjectRenameRow,
} from "./singleObjectRenameState.js";

describe("singleObjectRenameState", () => {
  it("detects and plans single-object rename dialogs", () => {
    const dialog = renameDialog({
      singleObjectName: "archive.txt",
      remoteConflictPolicy: "overwrite",
    });

    expect(singleObjectRenameRow(dialog)).toBe(renameObjectRow);
    expect(singleObjectRenameDestinationKey(dialog, renameObjectRow)).toBe("docs/archive.txt");
    expect(singleObjectRenamePlan(dialog, renameObjectRow)).toMatchObject({
      operation: "move",
      sourceBucket: "source-bucket",
      destinationBucket: "source-bucket",
      destinationPrefix: "docs/",
      remoteConflictPolicy: "overwrite",
      requiresMultipartCopy: false,
      items: [
        {
          sourceKey: "docs/report.txt",
          destinationKey: "docs/archive.txt",
          size: 1024,
          deleteOriginalAfterCopy: true,
        },
      ],
      prefixItems: [],
    });
  });

  it("uses the relative row name as the default single-object name", () => {
    expect(singleObjectRenameDefaultName(renameObjectRow, "docs/")).toBe("report.txt");
    expect(singleObjectRenameDefaultName(renameObjectRow, "other/")).toBe("report.txt");
  });

  it("marks large single-object renames as multipart copy plans", () => {
    const largeRow = { ...renameObjectRow, size: SINGLE_COPY_LIMIT_BYTES + 1 };

    expect(singleObjectRenamePlan(renameDialog({ rows: [largeRow] }), largeRow)).toMatchObject({
      requiresMultipartCopy: true,
    });
  });

  it("ignores dialogs that are not single object moves", () => {
    expect(singleObjectRenameRow(renameDialog({ operation: "copy" }))).toBeUndefined();
    expect(
      singleObjectRenameRow(
        renameDialog({
          rows: [
            renameObjectRow,
            { ...renameObjectRow, id: "object:docs/other.txt", key: "docs/other.txt" },
          ],
        }),
      ),
    ).toBeUndefined();
    expect(
      singleObjectRenameRow(
        renameDialog({
          rows: [{ ...renameObjectRow, type: "prefix", id: "prefix:docs/archive/" }],
        }),
      ),
    ).toBeUndefined();
    expect(
      singleObjectRenameDestinationKey(
        renameDialog({ singleObjectName: undefined }),
        renameObjectRow,
      ),
    ).toBe(`${renameDialogSource.prefix}report.txt`);
  });
});
