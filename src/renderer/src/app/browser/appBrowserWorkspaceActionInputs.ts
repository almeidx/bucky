import { type BrowseTabState } from "../../../../shared/types.js";
import { type useSidebarNavigationActions } from "../../components/chrome/useSidebarNavigationActions.js";
import { type DialogState } from "../../state/dialogStore.js";
import { type ObjectPageState } from "../../state/objectPageStore.js";
import { type useLoadAllActions } from "../load-all/useLoadAllActions.js";
import { type AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import { type AppBrowserCoreActions } from "./useAppBrowserCoreActions.js";
export {
  buildWorkspaceBrowserPanelOptions,
  buildWorkspaceObjectSelectionOptions,
  buildWorkspaceTableViewStateOptions,
} from "./appBrowserWorkspaceTableActionInputs.js";

type LoadAllOptions = Parameters<typeof useLoadAllActions>[0];

export function buildWorkspaceLoadAllOptions(
  {
    api,
    browserRequests,
    bucketActions,
    rowSoftCeilingActions,
    setters,
    snapshotActions,
  }: AppBrowserActionsOptions,
  { viewStateActions }: AppBrowserCoreActions,
  dialog: DialogState,
  page: ObjectPageState,
  activeTab: BrowseTabState | undefined,
): LoadAllOptions {
  return {
    activeTab,
    api,
    dialog,
    page,
    loadAllRequests: browserRequests.loadAll,
    isRowSoftCeilingReached: rowSoftCeilingActions.isRowSoftCeilingReached,
    latestActiveTab: snapshotActions.latestActiveTab,
    openRowSoftCeilingDialog: rowSoftCeilingActions.openRowSoftCeilingDialog,
    setDialog: setters.setDialog,
    setObjectPage: setters.setObjectPage,
    updateViewState: viewStateActions.updateViewState,
    updateVisibleBucketStatus: bucketActions.updateVisibleBucketStatus,
  };
}

type SidebarNavigationOptions = Parameters<typeof useSidebarNavigationActions>[0];

export function buildWorkspaceSidebarNavigationOptions(
  {
    api,
    browserRequests,
    bucketActions,
    contextMenuActions,
    setters,
    snapshotActions,
  }: AppBrowserActionsOptions,
  { prefixPageListActions }: AppBrowserCoreActions,
  activeTab: BrowseTabState | undefined,
): SidebarNavigationOptions {
  return {
    activeTab,
    api,
    applySnapshot: snapshotActions.applySnapshot,
    closeContextMenus: contextMenuActions.closeContextMenus,
    cleanupActions: browserRequests.cleanup,
    directJumpRequests: browserRequests.directJump,
    focusActions: browserRequests.focus,
    invalidateBucketListRequest: bucketActions.invalidateBucketListRequest,
    latestActiveTab: snapshotActions.latestActiveTab,
    latestSnapshot: snapshotActions.latestSnapshot,
    loadAllRequests: browserRequests.loadAll,
    loadBuckets: bucketActions.loadBuckets,
    pageListRequests: browserRequests.pageList,
    refreshPrefix: prefixPageListActions.refreshPrefix,
    setBuckets: setters.setBuckets,
    setObjectPage: setters.setObjectPage,
    setOpeningBucket: setters.setOpeningBucket,
    setPreview: setters.setPreview,
    setSwitchingConnectionId: setters.setSwitchingConnectionId,
    showBucketContextMenu: contextMenuActions.showBucketContextMenu,
    tabActivationRequests: browserRequests.tabActivation,
  };
}
