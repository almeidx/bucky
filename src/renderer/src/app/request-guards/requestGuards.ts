import { onAppSessionReset } from "../../state/appSession.js";
import { setLoadAllRequest, setPageListRequest } from "../../state/requestLifecycleStore.js";

export interface CurrentRef<T> {
	current: T;
}

export interface LoadAllCancelState {
	requestId?: string;
	canceled: boolean;
	rowsLoaded: number;
}

export interface PageListCancelState {
	requestId: string;
	kind: "refresh" | "prefetch";
	canceled: boolean;
}

export interface PageListRequestOptions {
	allowRefreshSupersession?: boolean;
}

export function createCounterRequestGuards() {
	let current = 0;

	function beginRequest(): number {
		current += 1;
		return current;
	}

	function invalidateRequest(): void {
		current += 1;
	}

	function isCurrentRequest(requestId: number): boolean {
		return current === requestId;
	}

	return { beginRequest, invalidateRequest, isCurrentRequest };
}

const bucketListRequests = createCounterRequestGuards();
const directJumpRequests = createCounterRequestGuards();
const objectDetailsRequests = createCounterRequestGuards();
const tabActivationRequests = createCounterRequestGuards();
let requestSequence = 0;
let pageListCancel: PageListCancelState | undefined;
let prefetchContinuation: string | undefined;
let loadAllCancel: LoadAllCancelState | undefined;

onAppSessionReset(() => {
	requestSequence = 0;
	pageListCancel = undefined;
	prefetchContinuation = undefined;
	loadAllCancel = undefined;
	bucketListRequests.invalidateRequest();
	directJumpRequests.invalidateRequest();
	objectDetailsRequests.invalidateRequest();
	tabActivationRequests.invalidateRequest();
});

/** Request ids for the main process share one sequence so they stay unique across request kinds. */
export function nextRequestId(reason: string): string {
	requestSequence += 1;
	return `${reason}-${requestSequence}`;
}

export const beginBucketListRequest = bucketListRequests.beginRequest;
export const invalidateBucketListRequest = bucketListRequests.invalidateRequest;
export const isCurrentBucketListRequest = bucketListRequests.isCurrentRequest;

export const beginObjectDetailsRequest = objectDetailsRequests.beginRequest;
export const invalidateObjectDetailsRequest = objectDetailsRequests.invalidateRequest;
export const isCurrentObjectDetailsRequest = objectDetailsRequests.isCurrentRequest;

export const beginTabActivationRequest = tabActivationRequests.beginRequest;
export const invalidateTabActivationRequest = tabActivationRequests.invalidateRequest;
export const isCurrentTabActivationRequest = tabActivationRequests.isCurrentRequest;

/** A direct jump replaces whatever the browser was loading, so every competing request goes stale with it. */
export function beginDirectJumpRequest(): number {
	invalidateTabActivationRequest();
	invalidatePageListRequest();
	invalidateLoadAllRequest();
	const requestId = directJumpRequests.beginRequest();
	invalidateObjectDetailsRequest();
	return requestId;
}

export const invalidateDirectJumpRequest = directJumpRequests.invalidateRequest;
export const isCurrentDirectJumpRequest = directJumpRequests.isCurrentRequest;

export function beginPageListRequest(
	kind: PageListCancelState["kind"],
	options: PageListRequestOptions = {},
): PageListCancelState {
	invalidateTabActivationRequest();
	invalidateLoadAllRequest();
	const requestId = nextRequestId(kind === "prefetch" ? "prefetch" : "prefix");
	const cancelState: PageListCancelState = { requestId, kind, canceled: false };
	pageListCancel = cancelState;
	setPageListRequest({
		requestId,
		kind,
		canceling: false,
		...(options.allowRefreshSupersession ? { allowRefreshSupersession: true } : {}),
	});
	return cancelState;
}

export function invalidatePageListRequest(): void {
	pageListCancel = undefined;
	prefetchContinuation = undefined;
	setPageListRequest(undefined);
}

export function isCurrentPageListRequest(cancelState: PageListCancelState): boolean {
	return pageListCancel === cancelState;
}

export function cancelPageListRequest(): PageListCancelState | undefined {
	const cancelState = pageListCancel;
	if (!cancelState) {
		return undefined;
	}
	cancelState.canceled = true;
	setPageListRequest((current) => (current ? { ...current, canceling: true } : current));
	return cancelState;
}

export function finishPageListRequest(cancelState: PageListCancelState): void {
	if (pageListCancel === cancelState) {
		pageListCancel = undefined;
		setPageListRequest(undefined);
	}
}

export function isPrefetchContinuationActive(continuationToken: string): boolean {
	return prefetchContinuation === continuationToken;
}

export function setPrefetchContinuation(continuationToken: string | undefined): void {
	prefetchContinuation = continuationToken;
}

export function beginLoadAllRequest(rowsLoaded: number): LoadAllCancelState {
	const cancelState: LoadAllCancelState = { canceled: false, rowsLoaded };
	loadAllCancel = cancelState;
	return cancelState;
}

export function setLoadAllPageRequest(cancelState: LoadAllCancelState, requestId: string, rowsLoaded: number): void {
	cancelState.requestId = requestId;
	cancelState.rowsLoaded = rowsLoaded;
	setLoadAllRequest({ requestId, loadedCount: rowsLoaded, canceling: false });
}

export function invalidateLoadAllRequest(): void {
	loadAllCancel = undefined;
	setLoadAllRequest(undefined);
}

export function isCurrentLoadAllRequest(cancelState: LoadAllCancelState): boolean {
	return loadAllCancel === cancelState;
}

export function cancelLoadAllRequest(): LoadAllCancelState | undefined {
	const cancelState = loadAllCancel;
	if (!cancelState) {
		return undefined;
	}
	cancelState.canceled = true;
	setLoadAllRequest((current) => (current ? { ...current, canceling: true } : current));
	return cancelState;
}

export function finishLoadAllRequest(cancelState: LoadAllCancelState): void {
	if (loadAllCancel === cancelState) {
		loadAllCancel = undefined;
		setLoadAllRequest(undefined);
	}
}
