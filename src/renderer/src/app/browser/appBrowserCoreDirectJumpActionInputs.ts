import type { ObjectDetailsActions } from "../../components/browser/details/useObjectDetailsActions.js";
import type { BrowseTabState } from "../../../../shared/types.js";
import type { AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import type { useDirectJumpActions } from "../direct-jump/useDirectJumpActions.js";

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
  activeTab: BrowseTabState | undefined,
): DirectJumpOptions {
  return {
    activeTab,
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
