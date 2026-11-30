import { requestLoadAll } from "../../../app/load-all/loadAll.js";
import { getObjectPage } from "../../../state/objectPageStore.js";
import { getRendererActiveTab } from "../../../state/rendererSnapshotStore.js";
import { updateViewState } from "../view-state/viewState.js";
import type { ObjectTableSortColumn, ObjectTableSortState } from "./objectTableTypes.js";
import { getNextObjectTableSort, objectTableSortStateForView } from "./objectTableViewModel.js";

/**
 * Sorts by a column, toggling its direction. A listing that is only partly
 * loaded cannot be sorted in place, so it asks to load the rest first.
 */
export async function requestSort(column: ObjectTableSortColumn): Promise<void> {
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

export async function updateFilterText(filterText: string): Promise<void> {
	await updateViewState({ filterText }, "Filter update failed");
}

type ObjectTableSortActionPlan =
	| { kind: "noop" }
	| { kind: "request-load-all"; sort: ObjectTableSortState }
	| { kind: "update-view-state"; sort: ObjectTableSortState & { complete: boolean } };

interface ObjectTableSortActionPlanOptions {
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

// TRANSITIONAL(untangle): remove with app/controller
export interface ObjectTableViewStateActions {
	requestSort: (column: ObjectTableSortColumn) => Promise<void>;
	updateFilterText: (filterText: string) => Promise<void>;
}

const objectTableViewStateActions: ObjectTableViewStateActions = { requestSort, updateFilterText };

// TRANSITIONAL(untangle): remove with app/controller
export function createObjectTableViewStateActions(_options: object): ObjectTableViewStateActions {
	return objectTableViewStateActions;
}
