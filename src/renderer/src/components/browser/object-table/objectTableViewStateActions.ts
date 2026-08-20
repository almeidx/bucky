import type { LoadAllActions } from "../../../app/load-all/useLoadAllActions.js";
import { getObjectPage } from "../../../state/objectPageStore.js";
import { getRendererActiveTab } from "../../../state/rendererSnapshotStore.js";
import type { ViewStateActions } from "../view-state/useViewStateActions.js";
import type { ObjectTableSortColumn, ObjectTableSortState } from "./objectTableTypes.js";
import { getNextObjectTableSort, objectTableSortStateForView } from "./objectTableViewModel.js";

interface ObjectTableViewStateActionsOptions {
  requestLoadAll: LoadAllActions["requestLoadAll"];
  updateViewState: ViewStateActions["updateViewState"];
}

export interface ObjectTableViewStateActions {
  requestSort(column: ObjectTableSortColumn): Promise<void>;
  updateFilterText(filterText: string): Promise<void>;
}

export function createObjectTableViewStateActions({
  requestLoadAll,
  updateViewState,
}: ObjectTableViewStateActionsOptions): ObjectTableViewStateActions {
  async function requestSort(column: ObjectTableSortColumn): Promise<void> {
    // Read the tab and the page here rather than subscribing: this builder runs
    // in the app root, where a subscription would re-render the whole shell on
    // every listing and every tab edit to keep a value only this handler reads.
    const activeTab = getRendererActiveTab();
    const page = getObjectPage();
    const plan = objectTableSortActionPlan({
      column,
      loadAllSortAvailable: Boolean(activeTab?.connectionId && activeTab.bucket),
      pageFullyLoaded: page.fullyLoaded,
      pageIsTruncated: page.isTruncated,
      tableSort: objectTableSortStateForView(
        activeTab ? { filterText: activeTab.filterText, sort: activeTab.sort } : undefined,
      ),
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
