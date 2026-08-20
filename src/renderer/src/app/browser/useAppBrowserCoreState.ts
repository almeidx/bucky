import type { BrowseTabState } from "../../../../shared/types.js";
import { useObjectPageState, type ObjectPageState } from "../../state/objectPageStore.js";
import { useRendererActiveTab } from "../../state/rendererSnapshotStore.js";

export interface AppBrowserCoreState {
  activeTab: BrowseTabState | undefined;
  page: ObjectPageState;
}

export function useAppBrowserCoreState(): AppBrowserCoreState {
  const activeTab = useRendererActiveTab();
  const page = useObjectPageState();

  return { activeTab, page };
}
