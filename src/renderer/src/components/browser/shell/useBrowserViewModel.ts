import { buildBrowserViewModel, type BrowserViewModel } from "./browserViewModelState.js";
import { useFocusedRowId } from "../../../state/objectListFocusStore.js";
import { useObjectPageState } from "../../../state/objectPageStore.js";
import {
  useRendererActiveTab,
  useRendererConnections,
} from "../../../state/rendererSnapshotStore.js";

export type { BrowserViewModel, BrowserViewModelOptions } from "./browserViewModelState.js";

export function useBrowserViewModel(): BrowserViewModel {
  const activeTab = useRendererActiveTab();
  const connections = useRendererConnections();
  const focusedRowId = useFocusedRowId();
  const page = useObjectPageState();

  return buildBrowserViewModel({ activeTab, connections, focusedRowId, page });
}
