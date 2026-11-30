import { updateViewState } from "../../../app/viewState.js";
import { getObjectPage } from "../../../state/objectPageStore.js";
import { getRendererActiveTab } from "../../../state/rendererSnapshotStore.js";
import { requestLoadAll } from "../load-all/loadAll.js";
import type { ObjectTableSortColumn } from "./objectTableTypes.js";
import { getNextObjectTableSort, objectTableSortStateForView } from "./objectTableViewModel.js";

/**
 * Sorts by a column, toggling its direction. A listing that is only partly
 * loaded cannot be sorted in place, so it asks to load the rest first.
 */
export async function requestSort(column: ObjectTableSortColumn): Promise<void> {
	const page = getObjectPage();
	const sort = getNextObjectTableSort(objectTableSortStateForView(getRendererActiveTab()), column);
	if (page.isTruncated && !page.fullyLoaded) {
		requestLoadAll("sort", sort);
		return;
	}
	await updateViewState({ sort: { ...sort, complete: page.fullyLoaded } }, "Sort update failed");
}

export async function updateFilterText(filterText: string): Promise<void> {
	await updateViewState({ filterText }, "Filter update failed");
}
