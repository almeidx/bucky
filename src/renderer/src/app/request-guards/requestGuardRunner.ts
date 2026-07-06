import { createCounterRequestGuards } from "./counterRequestGuards.js";
import { createLoadAllRequestGuards } from "../load-all/loadAllRequestGuards.js";
import { createPageListRequestGuards } from "./pageListRequestGuards.js";
import { beginDirectJumpRequestWithInvalidation } from "./requestGuardDirectJump.js";
import {
  createRequestGuardRefs,
  nextSequencedRequestId,
  resetRequestGuardRefs,
} from "./requestGuardRefs.js";
import type { RequestGuardsOptions } from "./requestGuardTypes.js";

export function createRequestGuards({
  setLoadAllRequest,
  setPageListRequest,
}: RequestGuardsOptions) {
  const refs = createRequestGuardRefs();
  const directJumpRequests = createCounterRequestGuards(refs.directJumpRequestRef);
  const bucketListRequests = createCounterRequestGuards(refs.bucketListRequestRef);
  const tabActivationRequests = createCounterRequestGuards(refs.tabActivationRequestRef);
  const objectDetailsRequests = createCounterRequestGuards(refs.objectDetailsRequestRef);
  const loadAllRequests = createLoadAllRequestGuards({
    loadAllCancelRef: refs.loadAllCancelRef,
    setLoadAllRequest,
  });
  const invalidateLoadAllRequest = loadAllRequests.invalidateLoadAllRequest;
  const invalidateTabActivationRequest = tabActivationRequests.invalidateRequest;
  const pageListRequests = createPageListRequestGuards({
    pageListCancelRef: refs.pageListCancelRef,
    prefetchContinuationRef: refs.prefetchContinuationRef,
    setPageListRequest,
    invalidateLoadAllRequest,
    invalidateTabActivationRequest,
    nextRequestId,
  });

  function resetRequestGuards(): void {
    resetRequestGuardRefs(refs);
  }

  function nextRequestId(reason: string): string {
    return nextSequencedRequestId(refs.requestSequenceRef, reason);
  }

  function beginDirectJumpRequest(): number {
    return beginDirectJumpRequestWithInvalidation({
      directJumpRequests,
      loadAllRequests,
      objectDetailsRequests,
      pageListRequests,
      tabActivationRequests,
    });
  }

  return {
    beginBucketListRequest: bucketListRequests.beginRequest,
    beginDirectJumpRequest,
    beginLoadAllRequest: loadAllRequests.beginLoadAllRequest,
    beginObjectDetailsRequest: objectDetailsRequests.beginRequest,
    beginPageListRequest: pageListRequests.beginPageListRequest,
    beginTabActivationRequest: tabActivationRequests.beginRequest,
    cancelLoadAllRequest: loadAllRequests.cancelLoadAllRequest,
    cancelPageListRequest: pageListRequests.cancelPageListRequest,
    finishLoadAllRequest: loadAllRequests.finishLoadAllRequest,
    finishPageListRequest: pageListRequests.finishPageListRequest,
    invalidateBucketListRequest: bucketListRequests.invalidateRequest,
    invalidateDirectJumpRequest: directJumpRequests.invalidateRequest,
    invalidateLoadAllRequest,
    invalidateObjectDetailsRequest: objectDetailsRequests.invalidateRequest,
    invalidatePageListRequest: pageListRequests.invalidatePageListRequest,
    invalidateTabActivationRequest,
    isCurrentBucketListRequest: bucketListRequests.isCurrentRequest,
    isCurrentDirectJumpRequest: directJumpRequests.isCurrentRequest,
    isCurrentLoadAllRequest: loadAllRequests.isCurrentLoadAllRequest,
    isCurrentObjectDetailsRequest: objectDetailsRequests.isCurrentRequest,
    isCurrentPageListRequest: pageListRequests.isCurrentPageListRequest,
    isCurrentTabActivationRequest: tabActivationRequests.isCurrentRequest,
    isPrefetchContinuationActive: pageListRequests.isPrefetchContinuationActive,
    nextRequestId,
    resetRequestGuards,
    setLoadAllPageRequest: loadAllRequests.setLoadAllPageRequest,
    setPrefetchContinuation: pageListRequests.setPrefetchContinuation,
  };
}

export type RequestGuards = ReturnType<typeof createRequestGuards>;
