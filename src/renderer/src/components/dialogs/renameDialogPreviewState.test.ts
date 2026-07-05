import { describe, expect, it } from "vitest";
import { renameObjectRow } from "./renameDialogStateTestFixtures.js";
import { renamedObjectRow, renameOverwriteExamples } from "./renameDialogPreviewState.js";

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
