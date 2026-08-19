import type { useTabLifecycleActions } from "../../components/chrome/useTabLifecycleActions.js";
import type { BrowseTabState } from "../../../../shared/types.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import type { AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import type {
  PrefixPageListActions,
  PrefixPageListActionsOptions,
} from "../prefixes/prefixPageListTypes.js";

type TabLifecycleOptions = Parameters<typeof useTabLifecycleActions>[0];

export function buildCorePrefixPageListOptions(
  {
    api,
    browserRequests,
    bucketActions,
    regionPromptActions,
    rowSoftCeilingActions,
    setters,
    snapshotActions,
  }: AppBrowserActionsOptions,
  activeTab: BrowseTabState | undefined,
  page: ObjectPageState,
): PrefixPageListActionsOptions {
  return {
    activeTab,
    api,
    page,
    applyTabState: snapshotActions.applyTabState,
    directJumpRequests: browserRequests.directJump,
    isRowSoftCeilingReached: rowSoftCeilingActions.isRowSoftCeilingReached,
    latestActiveTab: snapshotActions.latestActiveTab,
    openRowSoftCeilingDialog: rowSoftCeilingActions.openRowSoftCeilingDialog,
    pageListRequests: browserRequests.pageList,
    promptForRegionAdoption: regionPromptActions.promptForRegionAdoption,
    setObjectPage: setters.setObjectPage,
    setOpeningBucket: setters.setOpeningBucket,
    updateVisibleBucketStatus: bucketActions.updateVisibleBucketStatus,
  };
}

export function buildCoreTabLifecycleOptions(
  {
    api,
    browserRequests,
    bucketActions,
    contextMenuActions,
    setters,
    snapshotActions,
  }: AppBrowserActionsOptions,
  { refreshPrefix }: Pick<PrefixPageListActions, "refreshPrefix">,
  activeTab: BrowseTabState | undefined,
): TabLifecycleOptions {
  return {
    activeTab,
    api,
    applySnapshot: snapshotActions.applySnapshot,
    cleanupActions: browserRequests.cleanup,
    closeContextMenus: contextMenuActions.closeContextMenus,
    focusActions: browserRequests.focus,
    invalidateBucketListRequest: bucketActions.invalidateBucketListRequest,
    latestActiveTab: snapshotActions.latestActiveTab,
    latestSnapshot: snapshotActions.latestSnapshot,
    loadBuckets: bucketActions.loadBuckets,
    refreshPrefix,
    setBuckets: setters.setBuckets,
    setObjectPage: setters.setObjectPage,
    setOpeningBucket: setters.setOpeningBucket,
    setPreview: setters.setPreview,
    tabActivationRequests: browserRequests.tabActivation,
  };
}
