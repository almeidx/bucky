import { ArrowDown, ArrowUp, ChevronsUpDown, type LucideIcon } from "lucide-react";
import { getNextObjectTableSort } from "./objectTableViewModel.js";
import {
  OBJECT_TABLE_SORT_COLUMNS,
  OBJECT_TABLE_SORT_LABELS,
  type ObjectTableSortColumn,
  type ObjectTableSortState,
} from "./objectTableTypes.js";

export interface ObjectTableResponsiveSortAction {
  column: ObjectTableSortColumn;
  direction: ObjectTableSortState["direction"];
  icon: LucideIcon;
  label: string;
}

export interface ObjectTableResponsiveSortModel {
  actions: ObjectTableResponsiveSortAction[];
  icon: LucideIcon;
  summary: string;
  triggerLabel: string;
}

export function buildObjectTableResponsiveSortModel(
  sort: ObjectTableSortState | undefined,
): ObjectTableResponsiveSortModel {
  const summary = sort
    ? `${OBJECT_TABLE_SORT_LABELS[sort.column]}, ${directionLabel(sort.direction)}`
    : "Default order";

  return {
    actions: OBJECT_TABLE_SORT_COLUMNS.map((column) => {
      const nextSort = getNextObjectTableSort(sort, column);
      return {
        column,
        direction: nextSort.direction,
        icon: directionIcon(nextSort.direction),
        label: nextActionLabel(sort, column, nextSort.direction),
      };
    }),
    icon: sort ? directionIcon(sort.direction) : ChevronsUpDown,
    summary: `Sort: ${summary}`,
    triggerLabel: `Sort objects. Current sort: ${summary}. Open sort actions.`,
  };
}

function directionIcon(direction: ObjectTableSortState["direction"]): LucideIcon {
  return direction === "asc" ? ArrowUp : ArrowDown;
}

function directionLabel(direction: ObjectTableSortState["direction"]): string {
  return direction === "asc" ? "ascending" : "descending";
}

function nextActionLabel(
  sort: ObjectTableSortState | undefined,
  column: ObjectTableSortColumn,
  direction: ObjectTableSortState["direction"],
): string {
  const columnLabel = OBJECT_TABLE_SORT_LABELS[column];
  const nextDirectionLabel = directionLabel(direction);
  return sort?.column === column
    ? `Reverse ${columnLabel} to ${nextDirectionLabel}`
    : `Sort ${columnLabel} ${nextDirectionLabel}`;
}
