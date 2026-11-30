import { useMemo } from "react";
import type { BrowseTabState, ObjectRow } from "../../../shared/types.js";
import { selectedRowsForTab } from "../app/state/appCollectionState.js";
import { getObjectPageRows, useObjectPageRows } from "./objectPageStore.js";
import { getRendererActiveTab, useRendererActiveTab } from "./rendererSnapshotStore.js";

interface ActiveObjectSelection {
	activeTab?: BrowseTabState;
	selectedRows: ObjectRow[];
}

export function getActiveObjectSelection(): ActiveObjectSelection {
	const activeTab = getRendererActiveTab();
	return { activeTab, selectedRows: selectedRowsForTab(activeTab, getObjectPageRows()) };
}

export function useActiveObjectSelection(): ActiveObjectSelection {
	const activeTab = useRendererActiveTab();
	const rows = useObjectPageRows();
	const selectedRows = useMemo(() => selectedRowsForTab(activeTab, rows), [activeTab, rows]);

	return useMemo(() => ({ activeTab, selectedRows }), [activeTab, selectedRows]);
}
