import type { TabSelectionPatch } from "../tabSelectionPatch.js";
import type { BrowseTabState, ObjectRow } from "../../../../../../shared/types.js";
import { selectedRowIdsForTab, uniqueStrings } from "../../../../app/state/appCollectionState.js";
import type { OptimisticRenameTarget } from "./optimisticRenameTargetState.js";

export function optimisticRenameSelectionPatch(
  tab: BrowseTabState,
  rows: ObjectRow[],
  target: OptimisticRenameTarget,
): TabSelectionPatch | undefined {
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
