import type { ObjectRow } from "../../../../shared/types.js";
import { useBrowserViewModel } from "../../components/browser/shell/useBrowserViewModel.js";
import { useObjectPageState, type ObjectPageState } from "../../state/objectPageStore.js";

export interface AppBrowserWorkspaceState {
  page: ObjectPageState;
  visibleRows: ObjectRow[];
}

export function useAppBrowserWorkspaceState(): AppBrowserWorkspaceState {
  const page = useObjectPageState();
  const { visibleRows } = useBrowserViewModel();

  return { page, visibleRows };
}
