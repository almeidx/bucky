import { describe, expect, it } from "vitest";
import type { ObjectRow, RowType } from "../../../../shared/types.js";
import { buildSelectionContextMenuModel } from "./selectionContextMenuModel.js";

describe("selectionContextMenuModel", () => {
  it("builds base selection and copy sections for prefix selections", () => {
    expect(sectionIds(buildSelectionContextMenuModel([row("prefix:configs/", "prefix")]))).toEqual([
      ["open-new-tab"],
      ["download", "download-options", "rename", "copy-remote"],
      ["copy-keys", "copy-uris"],
      ["calculate-size"],
      ["delete"],
    ]);
  });

  it("adds object-only actions for single non-prefix rows", () => {
    const model = buildSelectionContextMenuModel([row("object:manifest.json", "object")]);

    expect(model.singleObject?.key).toBe("manifest.json");
    expect(sectionIds(model)).toEqual([
      ["download", "download-options", "rename", "copy-remote"],
      ["copy-keys", "copy-uris"],
      ["preview", "tags", "metadata", "presign"],
      ["delete"],
    ]);
    expect(model.sections[2]).toEqual([
      { id: "preview", label: "Preview", objectKey: "manifest.json" },
      { id: "tags", label: "Edit Tags", objectKey: "manifest.json" },
      { id: "metadata", label: "Edit Metadata", objectKey: "manifest.json" },
      { id: "presign", label: "Create Presigned URL", objectKey: "manifest.json" },
    ]);
  });

  it("treats single folder markers as object-key actions", () => {
    const model = buildSelectionContextMenuModel([row("folder-marker:logs/", "folder-marker")]);

    expect(model.singleObject?.key).toBe("logs/");
    expect(sectionIds(model)[2]).toEqual(["preview", "tags", "metadata", "presign"]);
    expect(sectionIds(model)[3]).toEqual(["delete"]);
  });

  it("omits object-only and folder-size actions for multi-object selections", () => {
    const model = buildSelectionContextMenuModel([
      row("object:manifest.json", "object"),
      row("object:README.md", "object"),
    ]);

    expect(model.singleObject).toBeUndefined();
    expect(sectionIds(model)).toEqual([
      ["download", "download-options", "rename", "copy-remote"],
      ["copy-keys", "copy-uris"],
      ["delete"],
    ]);
  });

  it("adds folder-size actions for multi-row selections containing prefixes", () => {
    const model = buildSelectionContextMenuModel([
      row("prefix:configs/", "prefix"),
      row("object:manifest.json", "object"),
      row("prefix:volumes/", "prefix"),
    ]);

    expect(model.singleObject).toBeUndefined();
    expect(sectionIds(model)).toEqual([
      ["download", "download-options", "rename", "copy-remote"],
      ["copy-keys", "copy-uris"],
      ["calculate-size"],
      ["delete"],
    ]);
  });
});

function row(id: string, type: RowType): ObjectRow {
  const key = id.slice(id.indexOf(":") + 1);
  return {
    displayName: key.replace(/\/$/u, "") || key,
    id,
    key,
    type,
  };
}

function sectionIds(model: ReturnType<typeof buildSelectionContextMenuModel>): string[][] {
  return model.sections.map((section) => section.map((item) => item.id));
}
