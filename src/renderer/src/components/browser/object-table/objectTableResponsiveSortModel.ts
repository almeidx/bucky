import { ArrowDown, ArrowUp, ChevronsUpDown, type LucideIcon } from "lucide-react";
import { getNextObjectTableSort } from "./objectTableViewModel.js";
import {
  OBJECT_TABLE_SORT_COLUMNS,
  OBJECT_TABLE_SORT_LABELS,
  type ObjectTableSortColumn,
  type ObjectTableSortState,
} from "./objectTableTypes.js";

export interface ObjectTableResponsiveSortAction {
  ariaLabel: string;
  column: ObjectTableSortColumn;
  direction: ObjectTableSortState["direction"];
  directionLabel: string;
  icon: LucideIcon;
  label: string;
}

export interface ObjectTableResponsiveSortModel {
  actions: ObjectTableResponsiveSortAction[];
  icon: LucideIcon;
  menuLabel: string;
  summary: string;
  triggerLabel: string;
}

export function buildObjectTableResponsiveSortModel(
  sort: ObjectTableSortState | undefined,
): ObjectTableResponsiveSortModel {
  const summary = sort ? OBJECT_TABLE_SORT_LABELS[sort.column] : "Sort";

  return {
    actions: OBJECT_TABLE_SORT_COLUMNS.map((column) => {
      const nextSort = getNextObjectTableSort(sort, column);
      const label = OBJECT_TABLE_SORT_LABELS[column];
      const nextDirectionLabel = directionLabel(nextSort.direction);
      return {
        ariaLabel: `Sort by ${label}, ${nextDirectionLabel.toLowerCase()}`,
        column,
        direction: nextSort.direction,
        directionLabel: nextDirectionLabel,
        icon: directionIcon(nextSort.direction),
        label,
      };
    }),
    icon: sort ? directionIcon(sort.direction) : ChevronsUpDown,
    menuLabel: "Sort by",
    summary,
    triggerLabel: sort
      ? `Sort objects. Currently sorted by ${summary}, ${directionLabel(sort.direction).toLowerCase()}. Open sort menu.`
      : "Sort objects. Open sort menu.",
  };
}

function directionIcon(direction: ObjectTableSortState["direction"]): LucideIcon {
  return direction === "asc" ? ArrowUp : ArrowDown;
}

function directionLabel(direction: ObjectTableSortState["direction"]): string {
  return direction === "asc" ? "Ascending" : "Descending";
}
