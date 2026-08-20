import type { BrowseTabState, ObjectRow } from "../../../../shared/types.js";
import { useBrowserViewModel } from "../../components/browser/shell/useBrowserViewModel.js";
import { useObjectPageState, type ObjectPageState } from "../../state/objectPageStore.js";
import { useRendererActiveTab } from "../../state/rendererSnapshotStore.js";

export interface AppBrowserWorkspaceState {
  activeTab: BrowseTabState | undefined;
  page: ObjectPageState;
  visibleRows: ObjectRow[];
}

export function useAppBrowserWorkspaceState(): AppBrowserWorkspaceState {
  const activeTab = useRendererActiveTab();
  const page = useObjectPageState();
  const { visibleRows } = useBrowserViewModel();

  return { activeTab, page, visibleRows };
}
