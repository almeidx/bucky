import type { useBrowserPanelActions } from "../../components/browser/shell/useBrowserPanelActions.js";
import type {
  ObjectSelectionController,
  createObjectSelectionController,
} from "../../components/browser/selection/objectSelectionController.js";
import type {
  ObjectTableViewStateActions,
  createObjectTableViewStateActions,
} from "../../components/browser/object-table/objectTableViewStateActions.js";
import { getVisibleObjectRows } from "../../components/browser/shell/useBrowserViewModel.js";
import { getFocusedRowId, getSelectedIndexAnchor } from "../../state/objectListFocusStore.js";
import { getObjectPageRows } from "../../state/objectPageStore.js";
import type { AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import type { AppBrowserCoreActions } from "./useAppBrowserCoreActions.js";
import type { LoadAllActions } from "../load-all/useLoadAllActions.js";

type ObjectSelectionOptions = Parameters<typeof createObjectSelectionController>[0];
type TableViewStateOptions = Parameters<typeof createObjectTableViewStateActions>[0];
type BrowserPanelOptions = Parameters<typeof useBrowserPanelActions>[0];

export function buildWorkspaceObjectSelectionOptions(
  { browserRequests, contextMenuActions, refs, snapshotActions }: AppBrowserActionsOptions,
  { browserNavigationActions, objectDetailsActions, viewStateActions }: AppBrowserCoreActions,
): ObjectSelectionOptions {
  return {
    cleanupActions: browserRequests.cleanup,
    focusActions: browserRequests.focus,
    latestActiveTab: snapshotActions.latestActiveTab,
    latestFocusedRowId: getFocusedRowId,
    latestRows: getObjectPageRows,
    latestSelectedIndexAnchor: getSelectedIndexAnchor,
    latestVisibleRows: getVisibleObjectRows,
    tableRef: refs.tableRef,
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
  { contextMenuActions, snapshotActions }: AppBrowserActionsOptions,
  { onTableScroll, prefixPageListActions, browserNavigationActions }: AppBrowserCoreActions,
  { cancelLoadAllRows }: Pick<LoadAllActions, "cancelLoadAllRows">,
  objectSelection: ObjectSelectionController,
  { requestSort }: ObjectTableViewStateActions,
): BrowserPanelOptions {
  return {
    showWorkspaceContextMenu: contextMenuActions.showWorkspaceContextMenu,
    cancelLoadAllRows,
    cancelPageListRequest: prefixPageListActions.cancelPageListRequest,
    latestActiveTab: snapshotActions.latestActiveTab,
    objectSelection,
    onTableScroll,
    openFolderInNewTab: browserNavigationActions.openFolderInNewTab,
    openRow: browserNavigationActions.openRow,
    prefetchNextPage: prefixPageListActions.prefetchNextPage,
    refreshPrefix: prefixPageListActions.refreshPrefix,
    requestSort,
  };
}
