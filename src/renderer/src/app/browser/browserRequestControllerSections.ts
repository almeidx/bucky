import type { BrowserCleanupActions } from "../../components/browser/cleanup/useBrowserCleanupActions.js";
import type { RequestGuards } from "../request-guards/requestGuardRunner.js";
import type { BrowserRequestControllerStoreAccess } from "./browserRequestControllerState.js";

interface BrowserRequestControllerSectionsOptions {
  cleanup: BrowserCleanupActions;
  controllerState: BrowserRequestControllerStoreAccess;
  guards: RequestGuards;
}

export function buildBrowserRequestControllerSections({
  cleanup,
  controllerState,
  guards,
}: BrowserRequestControllerSectionsOptions) {
  return {
    bucketList: {
      beginBucketListRequest: guards.beginBucketListRequest,
      invalidateBucketListRequest: guards.invalidateBucketListRequest,
      isCurrentBucketListRequest: guards.isCurrentBucketListRequest,
    },
    cleanup,
    directJump: {
      beginDirectJumpRequest: guards.beginDirectJumpRequest,
      invalidateDirectJumpRequest: guards.invalidateDirectJumpRequest,
      isCurrentDirectJumpRequest: guards.isCurrentDirectJumpRequest,
    },
    focus: {
      setFocusedRowId: controllerState.setFocusedRowId,
      setSelectedIndexAnchor: controllerState.setSelectedIndexAnchor,
    },
    loadAll: {
      beginLoadAllRequest: guards.beginLoadAllRequest,
      cancelLoadAllRequest: guards.cancelLoadAllRequest,
      finishLoadAllRequest: guards.finishLoadAllRequest,
      invalidateLoadAllRequest: guards.invalidateLoadAllRequest,
      isCurrentLoadAllRequest: guards.isCurrentLoadAllRequest,
      nextLoadAllPageRequestId: () => guards.nextRequestId("load-all"),
      setLoadAllPageRequest: guards.setLoadAllPageRequest,
    },
    objectDetails: {
      beginObjectDetailsLoad: cleanup.beginObjectDetailsLoad,
      isCurrentObjectDetailsLoad: cleanup.isCurrentObjectDetailsLoad,
      nextPreviewRequestId: () => guards.nextRequestId("preview"),
      setObjectDetailsRequest: controllerState.setObjectDetailsRequest,
    },
    pageList: {
      beginPageListRequest: guards.beginPageListRequest,
      cancelPageListRequest: guards.cancelPageListRequest,
      finishPageListRequest: guards.finishPageListRequest,
      invalidatePageListRequest: guards.invalidatePageListRequest,
      isCurrentPageListRequest: guards.isCurrentPageListRequest,
      isPrefetchContinuationActive: guards.isPrefetchContinuationActive,
      setPrefetchContinuation: guards.setPrefetchContinuation,
    },
    state: controllerState.state,
    tabActivation: {
      beginTabActivationRequest: guards.beginTabActivationRequest,
      isCurrentTabActivationRequest: guards.isCurrentTabActivationRequest,
    },
  };
}
