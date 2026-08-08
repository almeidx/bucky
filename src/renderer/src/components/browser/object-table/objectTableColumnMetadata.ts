import { tableFeatures, type Column } from "@tanstack/react-table";
import type { ObjectRow } from "../../../../../shared/types.js";
import { OBJECT_TABLE_SORT_LABELS, type ObjectTableSortColumn } from "./objectTableTypes.js";

export type ObjectTableColumnCellRole = "cell" | "rowheader";

export interface ObjectTableColumnMeta {
  ariaColIndex: number;
  cellRole: ObjectTableColumnCellRole;
  colClassName: string;
  label: string;
  sortColumn: ObjectTableSortColumn;
}

// Sorting and selection live outside TanStack Table, so the only feature
// configuration is the type-only `columnMeta` slot for `columnDef.meta`.
export const OBJECT_TABLE_FEATURES = tableFeatures({
  columnMeta: {} as { objectTable?: ObjectTableColumnMeta },
});

export type ObjectTableFeatures = typeof OBJECT_TABLE_FEATURES;

const OBJECT_TABLE_COLUMN_CLASS_NAMES: Record<ObjectTableSortColumn, string> = {
  lastModified: "object-table-modified-column",
  name: "object-table-name-column",
  size: "object-table-size-column",
  type: "object-table-type-column",
};

export function createObjectTableColumnMeta(
  column: ObjectTableSortColumn,
  index: number,
): ObjectTableColumnMeta {
  return {
    ariaColIndex: index + 1,
    cellRole: column === "name" ? "rowheader" : "cell",
    colClassName: OBJECT_TABLE_COLUMN_CLASS_NAMES[column],
    label: OBJECT_TABLE_SORT_LABELS[column],
    sortColumn: column,
  };
}

export function objectTableColumnMeta(
  column: Column<ObjectTableFeatures, ObjectRow>,
): ObjectTableColumnMeta {
  const meta = column.columnDef.meta?.objectTable;
  if (!meta) {
    throw new Error(`Missing object table metadata for column ${column.id}.`);
  }
  return meta;
}
