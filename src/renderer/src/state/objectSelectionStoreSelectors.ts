import { useMemo } from "react";
import type { BrowseTabState, ObjectRow } from "../../../shared/types.js";
import { selectedRowsForTab } from "../app/state/appCollectionState.js";
import { useObjectPageRows } from "./objectPageStore.js";
import { useRendererActiveTab } from "./rendererSnapshotStore.js";

export interface ActiveObjectSelection {
  activeTab?: BrowseTabState;
  selectedRows: ObjectRow[];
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
