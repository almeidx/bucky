import type {
  ObjectDetailsActions,
  useObjectDetailsActions,
} from "../../components/browser/details/useObjectDetailsActions.js";
import type { useBrowserNavigationActions } from "../../components/browser/navigation/useBrowserNavigationActions.js";
import type { TabWriteQueue } from "../../components/browser/view-state/tabWriteQueue.js";
import type { useViewStateActions } from "../../components/browser/view-state/useViewStateActions.js";
import { getDialogState } from "../../state/dialogStore.js";
import type {
  DirectJumpActions,
  useDirectJumpActions,
} from "../direct-jump/useDirectJumpActions.js";
import type { PrefixPageListActions } from "../prefixes/prefixPageListTypes.js";
import type { useRegionAdoptionConfirmationActions } from "../region-adoption/useRegionAdoptionActions.js";
import type { AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
export {
  buildCorePrefixPageListOptions,
  buildCoreTabLifecycleOptions,
} from "./appBrowserCoreListingActionInputs.js";

type BrowserNavigationOptions = Parameters<typeof useBrowserNavigationActions>[0];

export function buildCoreBrowserNavigationOptions(
  { api, browserRequests, bucketActions, setters, snapshotActions }: AppBrowserActionsOptions,
  { refreshPrefix }: Pick<PrefixPageListActions, "refreshPrefix">,
  { loadInspector }: Pick<ObjectDetailsActions, "loadInspector">,
  tabWriteQueue: TabWriteQueue,
): BrowserNavigationOptions {
  return {
    api,
    applySnapshot: snapshotActions.applySnapshot,
    cleanupActions: browserRequests.cleanup,
    latestActiveTab: snapshotActions.latestActiveTab,
    latestSnapshot: snapshotActions.latestSnapshot,
    loadBucketsWithVisibleBucket: bucketActions.loadBucketsWithVisibleBucket,
    loadInspector,
    refreshPrefix,
    setObjectPage: setters.setObjectPage,
    tabWriteQueue,
  };
}

type DirectJumpOptions = Parameters<typeof useDirectJumpActions>[0];

export function buildCoreDirectJumpOptions(
  {
    api,
    browserRequests,
    bucketActions,
    regionPromptActions,
    rowSoftCeilingActions,
    setters,
    snapshotActions,
  }: AppBrowserActionsOptions,
  { loadObjectDetailsForLocation }: Pick<ObjectDetailsActions, "loadObjectDetailsForLocation">,
): DirectJumpOptions {
  return {
    api,
    applyTabState: snapshotActions.applyTabState,
    cleanupActions: browserRequests.cleanup,
    directJumpRequests: browserRequests.directJump,
    focusActions: browserRequests.focus,
    isRowSoftCeilingReached: rowSoftCeilingActions.isRowSoftCeilingReached,
    latestActiveTab: snapshotActions.latestActiveTab,
    loadBucketsWithVisibleBucket: bucketActions.loadBucketsWithVisibleBucket,
    loadObjectDetailsForLocation,
    openRowSoftCeilingDialog: rowSoftCeilingActions.openRowSoftCeilingDialog,
    promptForRegionAdoption: regionPromptActions.promptForRegionAdoption,
    setObjectPage: setters.setObjectPage,
    setOpeningBucket: setters.setOpeningBucket,
    setPreview: setters.setPreview,
    updateVisibleBucketStatus: bucketActions.updateVisibleBucketStatus,
  };
}

type ObjectDetailsOptions = Parameters<typeof useObjectDetailsActions>[0];

export function buildCoreObjectDetailsOptions({
  api,
  browserRequests,
  bucketActions,
  setters,
  snapshotActions,
}: AppBrowserActionsOptions): ObjectDetailsOptions {
  return {
    api,
    latestActiveTab: snapshotActions.latestActiveTab,
    objectDetailsRequests: browserRequests.objectDetails,
    setDialog: setters.setDialog,
    setInspector: setters.setInspector,
    setObjectDetailsRequest: browserRequests.objectDetails.setObjectDetailsRequest,
    setObjectPage: setters.setObjectPage,
    setPreview: setters.setPreview,
    setPreviewTarget: setters.setPreviewTarget,
    setPreviewRequest: setters.setPreviewRequest,
    updateVisibleBucketStatus: bucketActions.updateVisibleBucketStatus,
  };
}

type RegionAdoptionOptions = Parameters<typeof useRegionAdoptionConfirmationActions>[0];

export function buildCoreRegionAdoptionOptions(
  { api, setters, snapshotActions }: AppBrowserActionsOptions,
  { refreshPrefix }: Pick<PrefixPageListActions, "refreshPrefix">,
  { jumpPathFromTab }: Pick<DirectJumpActions, "jumpPathFromTab">,
): RegionAdoptionOptions {
  return {
    api,
    latestDialog: getDialogState,
    applyConfigSnapshot: snapshotActions.applyConfigSnapshot,
    jumpPathFromTab,
    latestActiveTab: snapshotActions.latestActiveTab,
    refreshPrefix,
    setDialog: setters.setDialog,
    setObjectPage: setters.setObjectPage,
  };
}

type ViewStateOptions = Parameters<typeof useViewStateActions>[0];

export function buildCoreViewStateOptions(
  { api, setters, snapshotActions }: AppBrowserActionsOptions,
  tabWriteQueue: TabWriteQueue,
): ViewStateOptions {
  return {
    api,
    applyTabState: snapshotActions.applyTabState,
    latestActiveTab: snapshotActions.latestActiveTab,
    setObjectPage: setters.setObjectPage,
    tabWriteQueue,
  };
}
