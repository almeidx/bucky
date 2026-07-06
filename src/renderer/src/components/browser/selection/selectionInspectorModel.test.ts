import { describe, expect, it } from "vitest";
import type { ObjectRow } from "../../../../../shared/types.js";
import {
  SELECTION_INSPECTOR_VISIBLE_ROW_LIMIT,
  buildSelectionInspectorModel,
} from "./selectionInspectorModel.js";

describe("selectionInspectorModel", () => {
  it("builds single-row detail state", () => {
    const selectedRow = row("object:logs/app.log", "object", "logs/app.log", 512);

    expect(buildSelectionInspectorModel([selectedRow])).toEqual({
      folderMarkerCount: 0,
      hiddenRowCount: 0,
      loadedBytes: 512,
      objectCount: 1,
      prefixCount: 0,
      showFolderMarkers: false,
      showLoadedSize: true,
      singleRow: selectedRow,
      title: "logs/app.log",
      visibleRows: [selectedRow],
    });
  });

  it("counts object, prefix, and folder-marker selections", () => {
    const rows = [
      row("object:logs/app.log", "object", "logs/app.log", 512),
      row("prefix:logs/archive/", "prefix", "logs/archive/"),
      row("folder-marker:logs/", "folder-marker", "logs/", 0),
      row("object:logs/readme.txt", "object", "logs/readme.txt"),
    ];

    expect(buildSelectionInspectorModel(rows)).toMatchObject({
      folderMarkerCount: 1,
      hiddenRowCount: 0,
      loadedBytes: 512,
      objectCount: 2,
      prefixCount: 1,
      showFolderMarkers: true,
      showLoadedSize: true,
      singleRow: undefined,
      title: "4 selected",
      visibleRows: rows,
    });
  });

  it("limits visible selected-row previews and reports the hidden count", () => {
    const rows = Array.from({ length: SELECTION_INSPECTOR_VISIBLE_ROW_LIMIT + 3 }, (_, index) =>
      row(`object:item-${index}.txt`, "object", `item-${index}.txt`, index),
    );

    expect(buildSelectionInspectorModel(rows)).toMatchObject({
      hiddenRowCount: 3,
      loadedBytes: 55,
      title: "11 selected",
      visibleRows: rows.slice(0, SELECTION_INSPECTOR_VISIBLE_ROW_LIMIT),
    });
  });
});

function row(id: string, type: ObjectRow["type"], key: string, size?: number): ObjectRow {
  return {
    id,
    type,
    key,
    displayName: key.split("/").filter(Boolean).at(-1) ?? key,
    size,
  };
}
