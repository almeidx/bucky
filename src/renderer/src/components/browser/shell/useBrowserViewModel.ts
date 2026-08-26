import { useLayoutEffect, useMemo } from "react";
import type { ObjectRow } from "../../../../../shared/types.js";
import { buildBrowserViewModel, type BrowserViewModel } from "./browserViewModelState.js";
import { getFilterDraftValue, useFilterDraftValue } from "../../../state/filterDraftStore.js";
import { setNavigationRowId, useNavigationRowId } from "../../../state/objectListFocusStore.js";
import { getObjectPage, useObjectPageState } from "../../../state/objectPageStore.js";
import {
  getRendererActiveTab,
  useRendererActiveTab,
  useRendererConnections,
} from "../../../state/rendererSnapshotStore.js";
import { visibleObjectTableRows } from "../object-table/objectTableViewModel.js";

export type { BrowserViewModel, BrowserViewModelOptions } from "./browserViewModelState.js";

export function useBrowserViewModel(): BrowserViewModel {
  const activeTab = useRendererActiveTab();
  const draftValue = useFilterDraftValue(activeTab?.id);
  const connections = useRendererConnections();
  const navigationRowId = useNavigationRowId();
  const page = useObjectPageState();

  const model = useMemo(() => {
    const activeTabWithDraft =
      activeTab && draftValue !== undefined ? { ...activeTab, filterText: draftValue } : activeTab;
    return buildBrowserViewModel({
      activeTab: activeTabWithDraft,
      connections,
      navigationRowId,
      page,
    });
  }, [activeTab, connections, draftValue, navigationRowId, page]);

  useLayoutEffect(() => {
    if (navigationRowId !== undefined) {
      return;
    }
    const restoredSelectionRow = model.visibleRows.find((row) =>
      model.selectedRowIdSet.has(row.id),
    );
    if (restoredSelectionRow) {
      setNavigationRowId(restoredSelectionRow.id);
    }
  }, [model.selectedRowIdSet, model.visibleRows, navigationRowId]);

  return model;
}

// The selection actions need the same rows the table shows, but they need them
// when the user acts rather than when their closures are built. Subscribing
// through `useBrowserViewModel` for that would re-render the caller on every
// listing, filter, focus and connection change; this recomputes the one field
// they read, from the same stores. The draft filter wins over the persisted one
// exactly as it does above, so acting on a pending filter edit selects what is
// on screen rather than what was last saved.
export function getVisibleObjectRows(): ObjectRow[] {
  const activeTab = getRendererActiveTab();
  const rows = getObjectPage().rows;
  if (!activeTab) {
    return visibleObjectTableRows(rows);
  }
  return visibleObjectTableRows(rows, {
    filterText: getFilterDraftValue(activeTab.id) ?? activeTab.filterText,
    sort: activeTab.sort,
  });
}
