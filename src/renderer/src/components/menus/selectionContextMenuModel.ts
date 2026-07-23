import type { ObjectRow } from "../../../../shared/types.js";

export type SelectionContextMenuItem =
  | { id: "open-new-tab"; label: "Open in New Tab"; prefix: string }
  | { id: "download"; label: "Download" }
  | { id: "download-options"; label: "Download Options" }
  | { id: "rename"; label: "Rename or Move" }
  | { id: "copy-remote"; label: "Copy to Prefix" }
  | { id: "calculate-size"; label: "Calculate Folder Size" }
  | { id: "delete"; label: "Delete" }
  | { id: "copy-keys"; label: "Copy Keys" }
  | { id: "copy-uris"; label: "Copy S3 URIs" }
  | { id: "preview"; label: "Preview"; objectKey: string }
  | { id: "tags"; label: "Edit Tags"; objectKey: string }
  | { id: "metadata"; label: "Edit Metadata"; objectKey: string }
  | { id: "presign"; label: "Create Presigned URL"; objectKey: string };

export type SelectionContextMenuSection = readonly SelectionContextMenuItem[];

export interface SelectionContextMenuModel {
  sections: readonly SelectionContextMenuSection[];
  singleObject?: ObjectRow;
}

const selectionActionSection = [
  { id: "download", label: "Download" },
  { id: "download-options", label: "Download Options" },
  { id: "rename", label: "Rename or Move" },
  { id: "copy-remote", label: "Copy to Prefix" },
] as const satisfies SelectionContextMenuSection;

const copyActionSection = [
  { id: "copy-keys", label: "Copy Keys" },
  { id: "copy-uris", label: "Copy S3 URIs" },
] as const satisfies SelectionContextMenuSection;

export function buildSelectionContextMenuModel(
  selectedRows: readonly ObjectRow[],
): SelectionContextMenuModel {
  const singleObject = selectedRows.length === 1 ? selectedRows[0] : undefined;
  const objectActionRow = singleObject?.type !== "prefix" ? singleObject : undefined;
  const prefixActionRow = singleObject?.type === "prefix" ? singleObject : undefined;
  const hasSelectedPrefixes = selectedRows.some((row) => row.type === "prefix");
  const sections: SelectionContextMenuSection[] = [selectionActionSection, copyActionSection];

  if (prefixActionRow) {
    sections.unshift([
      { id: "open-new-tab", label: "Open in New Tab", prefix: prefixActionRow.key },
    ]);
  }

  if (hasSelectedPrefixes) {
    sections.push([{ id: "calculate-size", label: "Calculate Folder Size" }]);
  }

  if (objectActionRow) {
    sections.push([
      { id: "preview", label: "Preview", objectKey: objectActionRow.key },
      { id: "tags", label: "Edit Tags", objectKey: objectActionRow.key },
      { id: "metadata", label: "Edit Metadata", objectKey: objectActionRow.key },
      { id: "presign", label: "Create Presigned URL", objectKey: objectActionRow.key },
    ]);
    sections.push([{ id: "delete", label: "Delete" }]);
    return { sections, singleObject: objectActionRow };
  }

  sections.push([{ id: "delete", label: "Delete" }]);
  return { sections };
}
