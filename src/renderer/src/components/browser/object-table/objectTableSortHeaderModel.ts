import { ArrowDown, ArrowUp, ChevronsUpDown, type LucideIcon } from "lucide-react";
import {
  OBJECT_TABLE_SORT_LABELS,
  type ObjectTableSortColumn,
  type ObjectTableSortState,
} from "./objectTableTypes.js";

export interface ObjectTableSortHeaderModel {
  ariaLabel: string;
  ariaSort?: "ascending" | "descending";
  buttonVariant: "ghost" | "secondary";
  column: ObjectTableSortColumn;
  columnIndex: number;
  description: string;
  icon: LucideIcon;
  label: string;
}

export function buildObjectTableSortHeaderModel(
  column: ObjectTableSortColumn,
  columnIndex: number,
  sort: ObjectTableSortState | undefined,
  label = OBJECT_TABLE_SORT_LABELS[column],
): ObjectTableSortHeaderModel {
  const active = sort?.column === column;
  const nextDirection = active && sort.direction === "asc" ? "descending" : "ascending";
  return {
    ariaLabel: `Sort by ${label.toLowerCase()}`,
    ariaSort: active ? (sort.direction === "desc" ? "descending" : "ascending") : undefined,
    buttonVariant: active ? "secondary" : "ghost",
    column,
    columnIndex,
    description: active
      ? `Currently sorted by ${label.toLowerCase()}, ${sort.direction === "asc" ? "ascending" : "descending"}. Activating reverses to ${nextDirection}.`
      : `Not currently sorted by ${label.toLowerCase()}. Activating sorts ascending.`,
    icon: !active ? ChevronsUpDown : sort.direction === "desc" ? ArrowDown : ArrowUp,
    label,
  };
}
