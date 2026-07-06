import type { AppState, BrowseTabState, ObjectRow } from "../../../../../../shared/types.js";
import { selectedRowIdsForTab, uniqueStrings } from "../../../../app/state/appCollectionState.js";
import type { OptimisticRenameTarget } from "./optimisticRenameTargetState.js";

export interface OptimisticRenameSelectionPatch {
  selectedKeys: string[];
  selectedRowIds: string[];
}

export function optimisticRenameSelectionPatch(
  tab: BrowseTabState,
  rows: ObjectRow[],
  target: OptimisticRenameTarget,
): OptimisticRenameSelectionPatch | undefined {
  const selectedRowIds = selectedRowIdsForTab(tab, rows);
  if (!selectedRowIds.includes(target.sourceId)) {
    return undefined;
  }

  const selectedRowsBefore = rows.filter((currentRow) => selectedRowIds.includes(currentRow.id));
  return {
    selectedKeys: uniqueStrings(
      selectedRowsBefore.map((currentRow) =>
        currentRow.id === target.sourceId ? target.destinationKey : currentRow.key,
      ),
    ),
    selectedRowIds: uniqueStrings(
      selectedRowIds.map((rowId) => (rowId === target.sourceId ? target.destinationId : rowId)),
    ),
  };
}

export function patchTabSelectionInState(
  state: AppState,
  tabIdToPatch: BrowseTabState["id"],
  patch: OptimisticRenameSelectionPatch,
): AppState {
  return {
    ...state,
    tabs: state.tabs.map((item) => (item.id === tabIdToPatch ? { ...item, ...patch } : item)),
  };
}
