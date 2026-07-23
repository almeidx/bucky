import {
  OBJECT_TABLE_SORT_LABELS,
  type ObjectTableSortColumn,
  type ObjectTableSortState,
} from "./objectTableTypes.js";
import { cn } from "../../../lib/utils.js";

export interface ObjectTableSortHeaderModel {
  ariaLabel: string;
  ariaSort: "ascending" | "descending" | "none";
  buttonVariant: "ghost" | "secondary";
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
    buttonVariant: active ? "secondary" : "ghost",
    column,
    columnIndex,
    iconClassName: cn(active && sort.direction === "desc" && "rotate-180"),
    label,
  };
}
