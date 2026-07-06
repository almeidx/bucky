import type { BrowseTabState, ObjectRow } from "../../../../shared/types.js";
import { useBrowserViewModel } from "../../components/browser/shell/useBrowserViewModel.js";
import { useDialogState, type DialogState } from "../../state/dialogStore.js";
import { useObjectPageState, type ObjectPageState } from "../../state/objectPageStore.js";
import { useRendererActiveTab } from "../../state/rendererSnapshotStore.js";

export interface AppBrowserWorkspaceState {
  activeTab: BrowseTabState | undefined;
  dialog: DialogState;
  page: ObjectPageState;
  visibleRows: ObjectRow[];
}

export function useAppBrowserWorkspaceState(): AppBrowserWorkspaceState {
  const dialog = useDialogState();
  const activeTab = useRendererActiveTab();
  const page = useObjectPageState();
  const { visibleRows } = useBrowserViewModel();

  return { activeTab, dialog, page, visibleRows };
}
