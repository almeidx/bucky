import type { BrowseTabState } from "../../../../shared/types.js";
import { useDialogState, type DialogState } from "../../state/dialogStore.js";
import { useObjectPageState, type ObjectPageState } from "../../state/objectPageStore.js";
import { useRendererActiveTab } from "../../state/rendererSnapshotStore.js";

export interface AppBrowserCoreState {
  activeTab: BrowseTabState | undefined;
  dialog: DialogState;
  page: ObjectPageState;
}

export function useAppBrowserCoreState(): AppBrowserCoreState {
  const dialog = useDialogState();
  const activeTab = useRendererActiveTab();
  const page = useObjectPageState();

  return { activeTab, dialog, page };
}
