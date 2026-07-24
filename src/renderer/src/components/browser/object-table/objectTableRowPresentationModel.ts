import type { ObjectRow } from "../../../../../shared/types.js";
import { formatRowStatus } from "../../../formatters.js";

export type ObjectTableRowIconKind = "file" | "folder" | "folder-open";
export type ObjectTableRowStatusVariant = "destructive" | "secondary";

export interface ObjectTableRowPresentationModel {
  ariaRowIndex: number;
  elementId: string;
  iconKind: ObjectTableRowIconKind;
  status?: {
    label: string;
    variant: ObjectTableRowStatusVariant;
  };
}

export function buildObjectTableRowPresentationModel(
  row: ObjectRow,
  index: number,
): ObjectTableRowPresentationModel {
  return {
    ariaRowIndex: index + 2,
    elementId: objectRowElementId(row.id),
    iconKind: objectTableRowIconKind(row),
    status: objectTableRowStatus(row),
  };
}

export function objectRowElementId(rowId: string): string {
  const encoded = Array.from(rowId, (character) =>
    character.codePointAt(0)?.toString(16).padStart(2, "0"),
  ).join("-");
  return `object-row-${encoded}`;
}

export function objectTableCellElementId(rowElementId: string, columnIndex: number): string {
  return `${rowElementId}-cell-${columnIndex}`;
}

function objectTableRowIconKind(row: ObjectRow): ObjectTableRowIconKind {
  if (row.type === "prefix") {
    return "folder-open";
  }
  return row.type === "folder-marker" ? "folder" : "file";
}

function objectTableRowStatus(
  row: ObjectRow,
): ObjectTableRowPresentationModel["status"] | undefined {
  if (!row.status || row.status === "normal") {
    return undefined;
  }
  return {
    label: formatRowStatus(row),
    variant: row.status === "error" ? "destructive" : "secondary",
  };
}
