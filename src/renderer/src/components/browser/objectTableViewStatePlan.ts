import type { ObjectTableSortColumn, ObjectTableSortState } from "./objectTableTypes.js";
import { getNextObjectTableSort } from "./objectTableViewModel.js";

export type ObjectTableSortActionPlan =
  | { kind: "noop" }
  | { kind: "request-load-all"; sort: ObjectTableSortState }
  | { kind: "update-view-state"; sort: ObjectTableSortState & { complete: boolean } };

export interface ObjectTableSortActionPlanOptions {
  column: ObjectTableSortColumn;
  loadAllSortAvailable: boolean;
  pageFullyLoaded: boolean;
  pageIsTruncated: boolean;
  tableSort?: ObjectTableSortState;
}

export function objectTableSortActionPlan({
  column,
  loadAllSortAvailable,
  pageFullyLoaded,
  pageIsTruncated,
  tableSort,
}: ObjectTableSortActionPlanOptions): ObjectTableSortActionPlan {
  const sort = getNextObjectTableSort(tableSort, column);
  if (pageIsTruncated && !pageFullyLoaded) {
    return loadAllSortAvailable ? { kind: "request-load-all", sort } : { kind: "noop" };
  }
  return { kind: "update-view-state", sort: { ...sort, complete: pageFullyLoaded } };
}
