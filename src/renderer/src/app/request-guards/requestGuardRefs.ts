import type { CurrentRef, LoadAllCancelState, PageListCancelState } from "./requestGuardTypes.js";

export interface RequestGuardRefs {
  bucketListRequestRef: CurrentRef<number>;
  directJumpRequestRef: CurrentRef<number>;
  loadAllCancelRef: CurrentRef<LoadAllCancelState | undefined>;
  objectDetailsRequestRef: CurrentRef<number>;
  pageListCancelRef: CurrentRef<PageListCancelState | undefined>;
  prefetchContinuationRef: CurrentRef<string | undefined>;
  requestSequenceRef: CurrentRef<number>;
  tabActivationRequestRef: CurrentRef<number>;
}

export function createRequestGuardRefs(): RequestGuardRefs {
  return {
    bucketListRequestRef: currentRef(0),
    directJumpRequestRef: currentRef(0),
    loadAllCancelRef: currentRef<LoadAllCancelState | undefined>(undefined),
    objectDetailsRequestRef: currentRef(0),
    pageListCancelRef: currentRef<PageListCancelState | undefined>(undefined),
    prefetchContinuationRef: currentRef<string | undefined>(undefined),
    requestSequenceRef: currentRef(0),
    tabActivationRequestRef: currentRef(0),
  };
}

export function nextSequencedRequestId(
  requestSequenceRef: CurrentRef<number>,
  reason: string,
): string {
  requestSequenceRef.current += 1;
  return `${reason}-${requestSequenceRef.current}`;
}

export function resetRequestGuardRefs(refs: RequestGuardRefs): void {
  refs.pageListCancelRef.current = undefined;
  refs.loadAllCancelRef.current = undefined;
  refs.prefetchContinuationRef.current = undefined;
  refs.directJumpRequestRef.current += 1;
  refs.bucketListRequestRef.current += 1;
  refs.tabActivationRequestRef.current += 1;
  refs.objectDetailsRequestRef.current += 1;
}

function currentRef<T>(current: T): CurrentRef<T> {
  return { current };
}
