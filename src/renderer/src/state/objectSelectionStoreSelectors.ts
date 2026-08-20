import { useMemo } from "react";
import type { BrowseTabState, ObjectRow } from "../../../shared/types.js";
import { selectedRowsForTab } from "../app/state/appCollectionState.js";
import { objectPageStore, useObjectPageRows } from "./objectPageStore.js";
import { getRendererActiveTab, useRendererActiveTab } from "./rendererSnapshotStore.js";

export interface ActiveObjectSelection {
  activeTab?: BrowseTabState;
  selectedRows: ObjectRow[];
}

// The call-time twin of `useActiveObjectSelection`, for actions that need the
// selection as it is when they run rather than as it was when their owner last
// rendered.
export function getActiveObjectSelection(): ActiveObjectSelection {
  const activeTab = getRendererActiveTab();
  return { activeTab, selectedRows: selectedRowsForTab(activeTab, objectPageStore.state.rows) };
}

export function useActiveObjectSelection(): ActiveObjectSelection {
  const activeTab = useRendererActiveTab();
  const rows = useObjectPageRows();
  const selectedRows = useMemo(() => selectedRowsForTab(activeTab, rows), [activeTab, rows]);

  return useMemo(() => ({ activeTab, selectedRows }), [activeTab, selectedRows]);
}

export function useSelectedObjectRows(): ObjectRow[] {
  return useActiveObjectSelection().selectedRows;
}
