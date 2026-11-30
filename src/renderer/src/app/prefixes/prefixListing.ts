import { formatCount } from "../../../../shared/modelFormatting.js";
import type {
	AppState,
	BrowseTabState,
	ListPrefixResult,
	NormalizedError,
	ObjectRow,
} from "../../../../shared/types.js";
import { isRowSoftCeilingReached, openRowSoftCeilingDialog } from "../../components/dialogs/rowSoftCeiling.js";
import { setOpeningBucket } from "../../state/appUiStore.js";
import { isActiveDialogSource } from "../../state/dialogSourceActiveGuards.js";
import { dialogSourceFromTab } from "../../state/dialogSourceFactories.js";
import { isActiveDialogSourceInState } from "../../state/dialogSourceStateGuards.js";
import { getObjectPage, type ObjectPageState, setObjectPage } from "../../state/objectPageStore.js";
import { applyTabState, getRendererActiveTab } from "../../state/rendererSnapshotStore.js";
import { updateVisibleBucketStatus } from "../buckets/bucketList.js";
import { buckyApi } from "../buckyApi.js";
import { promptForRegionAdoption } from "../region-adoption/regionAdoptionPromptState.js";
import {
	beginPageListRequest,
	finishPageListRequest,
	invalidateDirectJumpRequest,
	isCurrentPageListRequest,
	isPrefetchContinuationActive,
	cancelPageListRequest as markPageListRequestCanceled,
	type PageListCancelState,
	setPrefetchContinuation,
} from "../request-guards/requestGuards.js";
import { mergeRows } from "../state/appCollectionState.js";
import { normalizedProviderError, userActionErrorMessage } from "../state/appErrorState.js";
import type { RegionRetryOptions } from "./prefixPageListTypes.js";
import {
	loadingPrefixObjectPage,
	prefixRefreshFailureState,
	prefixRefreshOptions,
	prefixStateUpdateFailedObjectPage,
	refreshedPrefixObjectPage,
	refreshedPrefixTab,
	restoredPrefixTab,
} from "./prefixRefreshState.js";

/** Lists the first page of `tab`'s prefix into the object page and persists the tab as loaded. */
export async function refreshPrefix(tab: BrowseTabState, retryOptions: RegionRetryOptions = {}): Promise<void> {
	const { bucket, connectionId } = tab;
	if (!connectionId || !bucket) {
		return;
	}
	const options = prefixRefreshOptions(tab, retryOptions);
	setOpeningBucket(undefined);
	invalidateDirectJumpRequest();
	const cancelState = beginPageListRequest("refresh");
	if (showStalePrefixRefreshStatus(options)) {
		finishPageListRequest(cancelState);
		return;
	}
	setObjectPage(loadingPrefixObjectPage);
	try {
		const result = await buckyApi().listPrefix({
			connectionId,
			bucket,
			prefix: tab.prefix,
			requestId: cancelState.requestId,
		});
		await applyRefreshedPrefix(tab, bucket, options, cancelState, result);
	} catch (error) {
		if (stopForSettledPageListRequest(cancelState, options)) {
			return;
		}
		if (promptForRegionAdoption(error, tab, { regionAdoptionAttempted: options.regionAdoptionAttempted })) {
			return;
		}
		const failure = prefixRefreshFailureState(error);
		updateVisibleBucketStatus(bucket, "error", failure.normalized);
		setObjectPage((current) => ({ ...current, loading: false, status: failure.status }));
	} finally {
		finishPageListRequest(cancelState);
	}
}

async function applyRefreshedPrefix(
	tab: BrowseTabState,
	bucket: string,
	options: RegionRetryOptions,
	cancelState: PageListCancelState,
	result: ListPrefixResult,
): Promise<void> {
	if (stopForSettledPageListRequest(cancelState, options)) {
		return;
	}
	const reachedCeiling = isRowSoftCeilingReached(result.rows.length, result.isTruncated);
	setObjectPage(refreshedPrefixObjectPage(result, reachedCeiling));
	updateVisibleBucketStatus(bucket, "verified");
	if (reachedCeiling) {
		openRowSoftCeilingDialog(result.rows.length);
	}
	const nextTab = options.restoreSelection ? restoredPrefixTab(tab, result.rows) : refreshedPrefixTab(tab);
	if (!isCurrentPageListRequest(cancelState) || showStalePrefixRefreshStatus(options)) {
		return;
	}
	let state: AppState;
	try {
		state = await buckyApi().updateTab(nextTab);
	} catch (error) {
		if (isCurrentPageListRequest(cancelState)) {
			setObjectPage((current) => prefixStateUpdateFailedObjectPage(current, error, "refresh"));
		}
		return;
	}
	if (
		!isCurrentPageListRequest(cancelState) ||
		showStalePrefixRefreshStatus(options) ||
		(options.source && !isActiveDialogSourceInState(state, options.source))
	) {
		return;
	}
	applyTabState(state);
}

/** Appends the next page of the active tab's prefix, unless that page is already being fetched. */
export async function prefetchNextPage(): Promise<void> {
	const tab = getRendererActiveTab();
	const page = getObjectPage();
	const { continuationToken } = page;
	if (!tab?.connectionId || !tab.bucket || !continuationToken || page.loading) {
		return;
	}
	const { bucket, connectionId } = tab;
	const options = prefixPrefetchOptions(tab);
	if (isPrefetchContinuationActive(continuationToken)) {
		return;
	}
	if (isRowSoftCeilingReached(page.rows.length, page.isTruncated)) {
		setObjectPage(prefetchRowSoftCeilingObjectPage);
		openRowSoftCeilingDialog(page.rows.length);
		return;
	}
	setPrefetchContinuation(continuationToken);
	const cancelState = beginPageListRequest("prefetch");
	if (showStalePrefixRefreshStatus(options)) {
		setPrefetchContinuation(undefined);
		finishPageListRequest(cancelState);
		return;
	}
	setObjectPage(loadingNextPageObjectPage);
	try {
		const result = await buckyApi().listPrefix({
			connectionId,
			bucket,
			prefix: tab.prefix,
			continuationToken,
			requestId: cancelState.requestId,
		});
		if (stopForSettledPageListRequest(cancelState, options)) {
			return;
		}
		const rows = mergeRows(getObjectPage().rows, result.rows);
		const reachedCeiling = isRowSoftCeilingReached(rows.length, result.isTruncated);
		setObjectPage(prefetchedNextPageObjectPage(rows, result, reachedCeiling));
		updateVisibleBucketStatus(bucket, "verified");
		if (reachedCeiling) {
			openRowSoftCeilingDialog(rows.length);
		}
	} catch (error) {
		if (stopForSettledPageListRequest(cancelState, options)) {
			return;
		}
		const failure = prefixPrefetchFailureState(error);
		updateVisibleBucketStatus(bucket, "error", failure.normalized);
		setObjectPage((current) => ({
			...current,
			continuationMessage: failure.status,
			continuationStatus: "failed",
			loading: false,
			status: failure.status,
		}));
	} finally {
		setPrefetchContinuation(undefined);
		finishPageListRequest(cancelState);
	}
}

/** Cancels the refresh or next-page request in flight; its response then only reports the cancellation. */
export function cancelPageListRequest(): void {
	const cancelState = markPageListRequestCanceled();
	if (!cancelState) {
		return;
	}
	void cancelListPrefixRequest(cancelState.requestId, cancelPageListRequestStatusLabel(cancelState));
	setObjectPage((current) => cancelingPageListObjectPage(current, cancelState));
}

async function cancelListPrefixRequest(requestId: string, label: string): Promise<void> {
	try {
		await buckyApi().cancelListPrefixRequest(requestId);
	} catch (error) {
		setObjectPage((current) => cancelPageListFailureObjectPage(current, label, error));
	}
}

export function setCanceledPageList(cancelState: PageListCancelState): void {
	setObjectPage((current) => canceledPageListObjectPage(current, cancelState));
}

/** Reports in the page status, and returns true, when the active tab has left the location `options.source` names. */
export function showStalePrefixRefreshStatus(options: RegionRetryOptions): boolean {
	if (!options.source || isActiveDialogSource(getRendererActiveTab(), options.source)) {
		return false;
	}
	setObjectPage((current) => stalePrefixRefreshObjectPage(current, options.staleStatus));
	return true;
}

/** A list response is dropped once its request was superseded, its location is no longer active, or it was canceled. */
function stopForSettledPageListRequest(cancelState: PageListCancelState, options: RegionRetryOptions): boolean {
	if (!isCurrentPageListRequest(cancelState) || showStalePrefixRefreshStatus(options)) {
		return true;
	}
	if (cancelState.canceled) {
		setCanceledPageList(cancelState);
		return true;
	}
	return false;
}

export function cancelPageListRequestStatusLabel(cancelState: PageListCancelState): string {
	return cancelState.kind === "prefetch" ? "Cancel next page load" : "Cancel prefix load";
}

export function cancelingPageListObjectPage(
	current: ObjectPageState,
	cancelState: PageListCancelState,
): ObjectPageState {
	const refreshingExistingRows = cancelState.kind === "refresh" && current.rows.length > 0;
	return {
		...current,
		status:
			cancelState.kind === "prefetch"
				? "Canceling next page load."
				: refreshingExistingRows
					? "Canceling refresh."
					: "Canceling prefix load.",
	};
}

export function cancelPageListFailureObjectPage(
	current: ObjectPageState,
	label: string,
	error: unknown,
): ObjectPageState {
	return {
		...current,
		status: `${label} failed: ${userActionErrorMessage(error)}`,
	};
}

export function canceledPageListObjectPage(
	current: ObjectPageState,
	cancelState: PageListCancelState,
): ObjectPageState {
	const refreshingExistingRows = cancelState.kind === "refresh" && current.rows.length > 0;
	return {
		...current,
		loading: false,
		status:
			cancelState.kind === "prefetch"
				? "Next page load canceled."
				: refreshingExistingRows
					? "Refresh canceled."
					: "Prefix load canceled.",
	};
}

export function stalePrefixRefreshObjectPage(current: ObjectPageState, staleStatus?: string): ObjectPageState {
	return {
		...current,
		loading: false,
		status: staleStatus ?? "Prefix context changed. Refresh again to continue.",
	};
}

export function prefixPrefetchOptions(tab: BrowseTabState): RegionRetryOptions {
	return { source: dialogSourceFromTab(tab) };
}

export function loadingNextPageObjectPage(current: ObjectPageState): ObjectPageState {
	return {
		...current,
		continuationMessage: undefined,
		continuationStatus: undefined,
		loading: true,
		status: "Loading next page.",
	};
}

function prefetchRowSoftCeilingObjectPage(current: ObjectPageState): ObjectPageState {
	const status = `Loaded ${formatCount(current.rows.length)} rows; row soft ceiling reached.`;
	return {
		...current,
		continuationMessage: status,
		continuationStatus: "row-ceiling",
		loading: false,
		status,
	};
}

export function prefetchedNextPageObjectPage(
	rows: ObjectRow[],
	result: ListPrefixResult,
	reachedCeiling: boolean,
): ObjectPageState {
	const status = reachedCeiling
		? `Loaded ${formatCount(rows.length)} rows; row soft ceiling reached.`
		: `Loaded ${formatCount(rows.length)} rows. ${result.statusMessage}`;
	return {
		rows,
		continuationToken: result.continuationToken,
		continuationMessage: result.isTruncated ? status : undefined,
		continuationStatus: reachedCeiling ? "row-ceiling" : undefined,
		isTruncated: result.isTruncated,
		loading: false,
		status,
		fullyLoaded: !result.isTruncated,
	};
}

export function prefixPrefetchFailureState(error: unknown): { normalized?: NormalizedError; status: string } {
	const normalized = normalizedProviderError(error);
	return {
		normalized,
		status:
			"Couldn't load more objects: " +
			(normalized?.message ?? (error instanceof Error ? error.message : "The request failed.")),
	};
}
