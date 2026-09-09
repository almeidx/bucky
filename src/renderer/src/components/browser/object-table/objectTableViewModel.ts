import { filterRows, sortRows } from "../../../../../shared/modelRowCollections.js";
import type { ObjectRow } from "../../../../../shared/types.js";
import {
  OBJECT_TABLE_SORT_COLUMN_SET,
  type ObjectTableSortColumn,
  type ObjectTableSortPatch,
  type ObjectTableSortState,
  type ObjectTableViewState,
} from "./objectTableTypes.js";

interface VisibleRowsCacheEntry {
  filterText: string;
  sortColumn?: ObjectTableSortColumn;
  sortDirection?: ObjectTableSortState["direction"];
  visibleRows: ObjectRow[];
}

// Keep only the latest view per immutable listing, shared by render and event
// readers. Weak keys let discarded listings go without retaining filter history.
const visibleRowsCache = new WeakMap<ObjectRow[], VisibleRowsCacheEntry>();

export function visibleObjectTableRows(
  rows: ObjectRow[],
  state?: ObjectTableViewState,
): ObjectRow[] {
  const filterText = state?.filterText ?? "";
  const sort = objectTableSortStateForView(state);
  const cached = visibleRowsCache.get(rows);
  if (
    cached &&
    cached.filterText === filterText &&
    cached.sortColumn === sort?.column &&
    cached.sortDirection === sort?.direction
  ) {
    return cached.visibleRows;
  }
  const filtered = filterRows(rows, filterText);
  const visibleRows = sort ? sortRows(filtered, sort.column, sort.direction) : filtered;
  visibleRowsCache.set(rows, {
    filterText,
    sortColumn: sort?.column,
    sortDirection: sort?.direction,
    visibleRows,
  });
  return visibleRows;
}

// Sorting reorders the filtered rows but cannot change how many survive the
// filter, so the count skips it. Sharing `filterRows` with
// `visibleObjectTableRows` keeps the two from drifting.
export function visibleObjectTableRowCount(
  rows: ObjectRow[],
  state?: ObjectTableViewState,
): number {
  return filterRows(rows, state?.filterText ?? "").length;
}

export function objectTableSortStateForView(
  state?: ObjectTableViewState,
): ObjectTableSortState | undefined {
  const sort = state?.sort;
  return sort && OBJECT_TABLE_SORT_COLUMN_SET.has(sort.column)
    ? {
        column: sort.column as ObjectTableSortColumn,
        direction: sort.direction,
      }
    : undefined;
}

export function getNextObjectTableSort(
  currentSort: ObjectTableSortState | undefined,
  column: ObjectTableSortColumn,
): ObjectTableSortPatch {
  const active = currentSort?.column === column;
  return {
    column,
    direction: active && currentSort.direction === "asc" ? "desc" : "asc",
  };
}
