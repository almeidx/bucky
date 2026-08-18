import type {
  CurrentRef,
  PageListCancelState,
  PageListRequestOptions,
  PageListRequestUpdater,
} from "./requestGuardTypes.js";

interface PageListRequestGuardsOptions {
  pageListCancelRef: CurrentRef<PageListCancelState | undefined>;
  prefetchContinuationRef: CurrentRef<string | undefined>;
  setPageListRequest(update: PageListRequestUpdater): void;
  invalidateLoadAllRequest(): void;
  invalidateTabActivationRequest(): void;
  nextRequestId(reason: string): string;
}

export function createPageListRequestGuards({
  pageListCancelRef,
  prefetchContinuationRef,
  setPageListRequest,
  invalidateLoadAllRequest,
  invalidateTabActivationRequest,
  nextRequestId,
}: PageListRequestGuardsOptions) {
  function beginPageListRequest(
    kind: PageListCancelState["kind"],
    options: PageListRequestOptions = {},
  ): PageListCancelState {
    invalidateTabActivationRequest();
    invalidateLoadAllRequest();
    const requestId = nextRequestId(kind === "prefetch" ? "prefetch" : "prefix");
    const cancelState: PageListCancelState = { requestId, kind, canceled: false };
    pageListCancelRef.current = cancelState;
    setPageListRequest({
      requestId,
      kind,
      canceling: false,
      ...(options.allowRefreshSupersession ? { allowRefreshSupersession: true } : {}),
    });
    return cancelState;
  }

  function invalidatePageListRequest(): void {
    pageListCancelRef.current = undefined;
    prefetchContinuationRef.current = undefined;
    setPageListRequest(undefined);
  }

  function isCurrentPageListRequest(cancelState: PageListCancelState): boolean {
    return pageListCancelRef.current === cancelState;
  }

  function cancelPageListRequest(): PageListCancelState | undefined {
    const cancelState = pageListCancelRef.current;
    if (!cancelState) {
      return undefined;
    }
    cancelState.canceled = true;
    setPageListRequest((current) => (current ? { ...current, canceling: true } : current));
    return cancelState;
  }

  function finishPageListRequest(cancelState: PageListCancelState): void {
    if (pageListCancelRef.current === cancelState) {
      pageListCancelRef.current = undefined;
      setPageListRequest(undefined);
    }
  }

  function isPrefetchContinuationActive(continuationToken: string): boolean {
    return prefetchContinuationRef.current === continuationToken;
  }

  function setPrefetchContinuation(continuationToken: string | undefined): void {
    prefetchContinuationRef.current = continuationToken;
  }

  return {
    beginPageListRequest,
    cancelPageListRequest,
    finishPageListRequest,
    invalidatePageListRequest,
    isCurrentPageListRequest,
    isPrefetchContinuationActive,
    setPrefetchContinuation,
  };
}
