import type { SortColumn, SortDirection } from "../../../../../shared/types.js";

export const OBJECT_TABLE_SORT_COLUMNS = [
  "name",
  "type",
  "size",
  "lastModified",
] as const satisfies readonly SortColumn[];

export type ObjectTableSortColumn = (typeof OBJECT_TABLE_SORT_COLUMNS)[number];

export const OBJECT_TABLE_SORT_COLUMN_SET = new Set<SortColumn>(OBJECT_TABLE_SORT_COLUMNS);

export interface ObjectTableSortState {
  column: ObjectTableSortColumn;
  direction: SortDirection;
}

export type ObjectTableSortPatch = ObjectTableSortState;

export interface ObjectTableViewState {
  filterText?: string;
  sort?: {
    column: SortColumn;
    direction: SortDirection;
  };
}

export interface ObjectTableVirtualRow {
  index: number;
}

export const OBJECT_TABLE_SORT_LABELS: Record<ObjectTableSortColumn, string> = {
  name: "Name",
  type: "Type",
  size: "Size",
  lastModified: "Last modified",
};
