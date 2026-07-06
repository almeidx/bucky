import {
  OBJECT_TABLE_SORT_LABELS,
  type ObjectTableSortColumn,
  type ObjectTableSortState,
} from "./objectTableTypes.js";

export interface ObjectTableSortHeaderModel {
  ariaLabel: string;
  ariaSort: "ascending" | "descending" | "none";
  buttonClassName: string;
  column: ObjectTableSortColumn;
  columnIndex: number;
  iconClassName: string;
  label: string;
}

export function buildObjectTableSortHeaderModel(
  column: ObjectTableSortColumn,
  columnIndex: number,
  sort: ObjectTableSortState | undefined,
  label = OBJECT_TABLE_SORT_LABELS[column],
): ObjectTableSortHeaderModel {
  const active = sort?.column === column;
  return {
    ariaLabel: `Sort by ${label.toLowerCase()}`,
    ariaSort: active ? (sort.direction === "desc" ? "descending" : "ascending") : "none",
    buttonClassName: active ? "sort active" : "sort",
    column,
    columnIndex,
    iconClassName: active && sort.direction === "desc" ? "flip" : "",
    label,
  };
}
