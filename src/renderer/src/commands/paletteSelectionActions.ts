import type { ObjectRow } from "../../../shared/types.js";
import type { PaletteAction } from "./paletteActionTypes.js";

export function buildSelectionPaletteActions(selectedRows: readonly ObjectRow[]): PaletteAction[] {
  if (selectedRows.length === 0) {
    return [];
  }
  return [
    { value: "download", label: "Download Selection" },
    { value: "download-options", label: "Download Options" },
    { value: "copy-key", label: "Copy Keys" },
    { value: "copy-uri", label: "Copy S3 URIs" },
    { value: "copy-selection", label: "Copy Selection to Prefix" },
    { value: "delete-selection", label: "Delete Selection" },
    { value: "rename-selection", label: "Rename or Move Selection" },
    ...singleObjectPaletteActions(selectedRows),
  ];
}

function singleObjectPaletteActions(selectedRows: readonly ObjectRow[]): PaletteAction[] {
  return selectedRows.length === 1 && selectedRows[0]?.type !== "prefix"
    ? [
        { value: "preview-object", label: "Preview Object" },
        { value: "edit-tags", label: "Edit Tags" },
        { value: "edit-metadata", label: "Edit Metadata" },
        { value: "presign-object", label: "Create Presigned URL" },
      ]
    : [];
}
