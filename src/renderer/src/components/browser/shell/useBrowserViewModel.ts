import { useMemo } from "react";
import { buildBrowserViewModel, type BrowserViewModel } from "./browserViewModelState.js";
import { useFilterDraftValue } from "../../../state/filterDraftStore.js";
import { useFocusedRowId } from "../../../state/objectListFocusStore.js";
import { useObjectPageState } from "../../../state/objectPageStore.js";
import {
  useRendererActiveTab,
  useRendererConnections,
} from "../../../state/rendererSnapshotStore.js";

export type { BrowserViewModel, BrowserViewModelOptions } from "./browserViewModelState.js";

export function useBrowserViewModel(): BrowserViewModel {
  const activeTab = useRendererActiveTab();
  const draftValue = useFilterDraftValue(activeTab?.id);
  const connections = useRendererConnections();
  const focusedRowId = useFocusedRowId();
  const page = useObjectPageState();

  return useMemo(() => {
    const activeTabWithDraft =
      activeTab && draftValue !== undefined ? { ...activeTab, filterText: draftValue } : activeTab;
    return buildBrowserViewModel({
      activeTab: activeTabWithDraft,
      connections,
      focusedRowId,
      page,
    });
  }, [activeTab, connections, draftValue, focusedRowId, page]);
}
