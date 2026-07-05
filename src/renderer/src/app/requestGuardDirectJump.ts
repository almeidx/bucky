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
