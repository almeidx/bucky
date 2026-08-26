import { describe, expect, it } from "vitest";
import { SINGLE_COPY_LIMIT_BYTES } from "../../../../shared/constants.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import {
  isSameRenameDialogScope,
  renameDialogWithFieldValue,
  updateRenameDialogField,
} from "./renameDialogFieldState.js";
import { renamedObjectRow, renameOverwriteExamples } from "./renameDialogPreviewState.js";
import {
  renameDialog,
  renameDialogSource,
  renameObjectRow,
} from "./renameDialogStateTestFixtures.js";
import { isRenameDisabled } from "./renameDialogSubmitState.js";
import {
  singleObjectRenameDefaultName,
  singleObjectRenameDestinationKey,
  singleObjectRenameNameError,
  singleObjectRenamePlan,
  singleObjectRenameRow,
} from "./singleObjectRenameState.js";

describe("renameDialogPreviewState", () => {
  it("builds optimistic renamed rows and overwrite examples", () => {
    expect(renamedObjectRow(renameObjectRow, "docs/archive.txt", "docs/")).toMatchObject({
      key: "docs/archive.txt",
      displayName: "archive.txt",
      selected: true,
    });

    expect(
      renameOverwriteExamples(
        [
          renameObjectRow,
          {
            ...renameObjectRow,
            id: "prefix:docs/photos/",
            key: "docs/photos/",
            type: "prefix",
          },
          { ...renameObjectRow, id: "object:docs/notes.txt", key: "docs/notes.txt" },
          { ...renameObjectRow, id: "object:docs/todo.txt", key: "docs/todo.txt" },
        ],
        "archive/",
        "docs/",
      ),
    ).toEqual(["archive/report.txt", "prefix archive/", "archive/notes.txt", "1 more target(s)"]);
  });
});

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

  it("rejects invalid single-object leaf names before plan creation", () => {
    const dialog = renameDialog();
    const invalidNames = [
      " report.txt",
      "report.txt ",
      ".",
      "..",
      "nested/report.txt",
      "report.txt/",
      "report\u0000.txt",
      "report\u202e.txt",
      "x".repeat(1_020),
    ];

    for (const singleObjectName of invalidNames) {
      expect(singleObjectRenameNameError(dialog, singleObjectName)).toBeDefined();
      expect(isRenameDisabled(renameDialog({ singleObjectName }))).toBe(true);
    }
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
          destinationPrefix: "archive/",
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
          destinationPrefix: "archive/",
          singleObjectName: undefined,
          typedTarget: "bucket",
          typedValue: "source-bucket",
          typed: "source-bucket",
        }),
      ),
    ).toBe(false);
  });

  it("blocks unsafe batch destinations and whitespace-only buckets", () => {
    for (const operation of ["move", "copy"] as const) {
      expect(isRenameDisabled(renameDialog({ operation, singleObjectName: undefined }))).toBe(true);
    }
    expect(
      isRenameDisabled(
        renameDialog({
          destinationBucket: "archive-bucket",
          singleObjectName: undefined,
        }),
      ),
    ).toBe(false);
    expect(
      isRenameDisabled(
        renameDialog({
          destinationBucket: "   ",
          destinationPrefix: "archive/",
          singleObjectName: undefined,
        }),
      ),
    ).toBe(true);
  });

  it("blocks recursive self-destinations only within the source bucket", () => {
    const prefixRow = {
      ...renameObjectRow,
      id: "prefix:docs/",
      key: "docs/",
      type: "prefix" as const,
    };

    for (const operation of ["move", "copy"] as const) {
      for (const destinationPrefix of ["docs/", "docs/archive/"]) {
        expect(
          isRenameDisabled(
            renameDialog({
              rows: [prefixRow],
              destinationPrefix,
              operation,
              singleObjectName: undefined,
            }),
          ),
        ).toBe(true);
      }
    }
    expect(
      isRenameDisabled(
        renameDialog({
          rows: [prefixRow],
          destinationBucket: "archive-bucket",
          destinationPrefix: "docs/",
          singleObjectName: undefined,
        }),
      ),
    ).toBe(false);
    expect(
      isRenameDisabled(
        renameDialog({
          rows: [prefixRow],
          destinationPrefix: "archive/docs/",
          singleObjectName: undefined,
        }),
      ),
    ).toBe(false);
  });
});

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

  it("matches rename scope by attempt, source, rows, operation, and typed target", () => {
    const dialog = renameDialog({ typedTarget: "prefix", typedValue: "docs/" });

    expect(isSameRenameDialogScope(dialog, dialog)).toBe(true);
    expect(isSameRenameDialogScope(renameDialog({ attemptId: 2 }), dialog)).toBe(false);
    expect(isSameRenameDialogScope(renameDialog({ operation: "copy" }), dialog)).toBe(false);
    expect(isSameRenameDialogScope(renameDialog({ typedTarget: "bucket" }), dialog)).toBe(false);
  });
});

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
    expect(singleObjectRenameDefaultName(renameObjectRow)).toBe("report.txt");
    expect(
      singleObjectRenameDefaultName({
        ...renameObjectRow,
        key: "external/raw\u202e.txt",
        displayName: "raw\\u202e.txt",
      }),
    ).toBe("raw\u202e.txt");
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

function setDialog(read: () => DialogState, assign: (next: DialogState) => void) {
  return (update: DialogStateUpdater): void => {
    assign(typeof update === "function" ? update(read()) : update);
  };
}
