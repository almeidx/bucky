import { type LoadAllActions } from "../../../app/load-all/useLoadAllActions.js";
import {
  useObjectPageFullyLoaded,
  useObjectPageIsTruncated,
} from "../../../state/objectPageStore.js";
import { useRendererActiveTab } from "../../../state/rendererSnapshotStore.js";
import { type ViewStateActions } from "../view-state/useViewStateActions.js";
import { type ObjectTableSortColumn, type ObjectTableSortState } from "./objectTableTypes.js";
import { getNextObjectTableSort, objectTableSortStateForView } from "./objectTableViewModel.js";

interface ObjectTableViewStateActionsOptions {
  requestLoadAll: LoadAllActions["requestLoadAll"];
  updateViewState: ViewStateActions["updateViewState"];
}

export interface ObjectTableViewStateActions {
  requestSort(column: ObjectTableSortColumn): Promise<void>;
  updateFilterText(filterText: string): Promise<void>;
}

export function useObjectTableViewStateActions({
  requestLoadAll,
  updateViewState,
}: ObjectTableViewStateActionsOptions): ObjectTableViewStateActions {
  const activeTab = useRendererActiveTab();
  const pageFullyLoaded = useObjectPageFullyLoaded();
  const pageIsTruncated = useObjectPageIsTruncated();
  const loadAllSortAvailable = Boolean(activeTab?.connectionId && activeTab.bucket);
  const tableSort = objectTableSortStateForView(
    activeTab ? { filterText: activeTab.filterText, sort: activeTab.sort } : undefined,
  );

  async function requestSort(column: ObjectTableSortColumn): Promise<void> {
    const plan = objectTableSortActionPlan({
      column,
      loadAllSortAvailable,
      pageFullyLoaded,
      pageIsTruncated,
      tableSort,
    });
    if (plan.kind === "request-load-all") {
      requestLoadAll("sort", plan.sort);
      return;
    }
    if (plan.kind === "update-view-state") {
      await updateViewState({ sort: plan.sort }, "Sort update failed");
    }
  }

  async function updateFilterText(filterText: string): Promise<void> {
    await updateViewState({ filterText }, "Filter update failed");
  }

  return { requestSort, updateFilterText };
}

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
