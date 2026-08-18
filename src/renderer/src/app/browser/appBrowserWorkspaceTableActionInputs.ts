import type { useBrowserPanelActions } from "../../components/browser/shell/useBrowserPanelActions.js";
import type {
  ObjectSelectionController,
  useObjectSelectionController,
} from "../../components/browser/selection/useObjectSelectionController.js";
import type {
  ObjectTableViewStateActions,
  useObjectTableViewStateActions,
} from "../../components/browser/object-table/useObjectTableViewStateActions.js";
import type { BrowseTabState, ObjectRow } from "../../../../shared/types.js";
import type { AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import type { AppBrowserCoreActions } from "./useAppBrowserCoreActions.js";
import type { LoadAllActions } from "../load-all/useLoadAllActions.js";

type ObjectSelectionOptions = Parameters<typeof useObjectSelectionController>[0];
type TableViewStateOptions = Parameters<typeof useObjectTableViewStateActions>[0];
type BrowserPanelOptions = Parameters<typeof useBrowserPanelActions>[0];

export function buildWorkspaceObjectSelectionOptions(
  { browserRequests, contextMenuActions, refs }: AppBrowserActionsOptions,
  { browserNavigationActions, objectDetailsActions, viewStateActions }: AppBrowserCoreActions,
  activeTab: BrowseTabState | undefined,
  rows: ObjectRow[],
  visibleRows: ObjectRow[],
): ObjectSelectionOptions {
  return {
    activeTab,
    cleanupActions: browserRequests.cleanup,
    focusActions: browserRequests.focus,
    rows,
    tableRef: refs.tableRef,
    visibleRows,
    closeContextMenus: contextMenuActions.closeContextMenus,
    loadInspector: objectDetailsActions.loadInspector,
    openRow: browserNavigationActions.openRow,
    showContextMenu: contextMenuActions.showContextMenu,
    updateViewState: viewStateActions.updateViewState,
  };
}

export function buildWorkspaceTableViewStateOptions(
  { requestLoadAll }: Pick<LoadAllActions, "requestLoadAll">,
  { viewStateActions }: AppBrowserCoreActions,
): TableViewStateOptions {
  return {
    requestLoadAll,
    updateViewState: viewStateActions.updateViewState,
  };
}

export function buildWorkspaceBrowserPanelOptions(
  { contextMenuActions }: AppBrowserActionsOptions,
  { onTableScroll, prefixPageListActions, browserNavigationActions }: AppBrowserCoreActions,
  { cancelLoadAllRows }: Pick<LoadAllActions, "cancelLoadAllRows">,
  objectSelection: ObjectSelectionController,
  { requestSort }: ObjectTableViewStateActions,
  activeTab: BrowseTabState | undefined,
): BrowserPanelOptions {
  return {
    activeTab,
    showWorkspaceContextMenu: contextMenuActions.showWorkspaceContextMenu,
    cancelLoadAllRows,
    cancelPageListRequest: prefixPageListActions.cancelPageListRequest,
    objectSelection,
    onTableScroll,
    openFolderInNewTab: browserNavigationActions.openFolderInNewTab,
    openRow: browserNavigationActions.openRow,
    refreshPrefix: prefixPageListActions.refreshPrefix,
    requestSort,
  };
}
