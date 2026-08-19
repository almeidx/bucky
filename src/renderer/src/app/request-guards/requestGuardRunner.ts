import { createLoadAllRequestGuards } from "../load-all/loadAllRequestGuards.js";
import { createPageListRequestGuards } from "./pageListRequestGuards.js";
import {
  createRequestGuardRefs,
  nextSequencedRequestId,
  resetRequestGuardRefs,
} from "./requestGuardRefs.js";
import { type CurrentRef, type RequestGuardsOptions } from "./requestGuardTypes.js";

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

export function createCounterRequestGuards(requestRef: CurrentRef<number>) {
  function beginRequest(): number {
    requestRef.current += 1;
    return requestRef.current;
  }

  function invalidateRequest(): void {
    requestRef.current += 1;
  }

  function isCurrentRequest(requestId: number): boolean {
    return requestRef.current === requestId;
  }

  return {
    beginRequest,
    invalidateRequest,
    isCurrentRequest,
  };
}

interface CounterRequestGuardSection {
  beginRequest(): number;
  invalidateRequest(): void;
}

interface LoadAllRequestGuardSection {
  invalidateLoadAllRequest(): void;
}

interface PageListRequestGuardSection {
  invalidatePageListRequest(): void;
}

export interface DirectJumpRequestGuardOptions {
  directJumpRequests: CounterRequestGuardSection;
  loadAllRequests: LoadAllRequestGuardSection;
  objectDetailsRequests: Pick<CounterRequestGuardSection, "invalidateRequest">;
  pageListRequests: PageListRequestGuardSection;
  tabActivationRequests: Pick<CounterRequestGuardSection, "invalidateRequest">;
}

export function beginDirectJumpRequestWithInvalidation({
  directJumpRequests,
  loadAllRequests,
  objectDetailsRequests,
  pageListRequests,
  tabActivationRequests,
}: DirectJumpRequestGuardOptions): number {
  tabActivationRequests.invalidateRequest();
  pageListRequests.invalidatePageListRequest();
  loadAllRequests.invalidateLoadAllRequest();
  const requestId = directJumpRequests.beginRequest();
  objectDetailsRequests.invalidateRequest();
  return requestId;
}
