import { formatCount } from "../../../../../shared/modelFormatting.js";
import type {
	AppState,
	BrowseTabState,
	ListPrefixResult,
	NormalizedError,
	ObjectRow,
} from "../../../../../shared/types.js";
import { buckyApi } from "../../../app/buckyApi.js";
import {
	beginPageListRequest,
	finishPageListRequest,
	invalidateDirectJumpRequest,
	isCurrentPageListRequest,
	isPrefetchContinuationActive,
	cancelPageListRequest as markPageListRequestCanceled,
	type PageListCancelState,
	setPrefetchContinuation,
} from "../../../app/request-guards/requestGuards.js";
import { mergeRows, selectedRowsForTab, uniqueStrings } from "../../../app/state/appCollectionState.js";
import { normalizedProviderError, userActionErrorMessage } from "../../../app/state/appErrorState.js";
import { setOpeningBucket } from "../../../state/appUiStore.js";
import {
	type DialogSource,
	dialogSourceFromTab,
	isActiveDialogSource,
	isActiveDialogSourceInState,
} from "../../../state/dialogSources.js";
import { getObjectPage, type ObjectPageState, setObjectPage } from "../../../state/objectPageStore.js";
import { applyTabState, getRendererActiveTab } from "../../../state/rendererSnapshotStore.js";
import { updateVisibleBucketStatus } from "../../buckets/bucketList.js";
import { promptForRegionAdoption } from "../region-adoption/regionAdoptionPromptState.js";
import { isRowSoftCeilingReached, openRowSoftCeilingDialog } from "../row-ceiling/rowSoftCeiling.js";

export interface RegionRetryOptions {
	regionAdoptionAttempted?: boolean;
	restoreSelection?: boolean;
	source?: DialogSource;
	staleStatus?: string;
}

interface PrefixListFailureState {
	normalized?: NormalizedError;
	status: string;
}

export const LOADING_PREFIX_STATUS = "Loading prefix.";
export const REFRESHING_OBJECTS_STATUS = "Refreshing objects.";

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
		// Checked here rather than inside the awaited call: returning from this
		// frame settles the request in the same tick as the status it reports.
		if (stopForSettledPageListRequest(cancelState, options)) {
			return;
		}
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

export function cancelPageListRequest(): void {
	const cancelState = markPageListRequestCanceled();
	if (!cancelState) {
		return;
	}
	void cancelListPrefixRequest(cancelState.requestId, cancelPageListRequestStatusLabel(cancelState));
	setObjectPage((current) => cancelingPageListObjectPage(current, cancelState));
}

export async function cancelListPrefixRequest(requestId: string, label: string): Promise<void> {
	try {
		await buckyApi().cancelListPrefixRequest(requestId);
	} catch (error) {
		setObjectPage((current) => ({ ...current, status: `${label} failed: ${userActionErrorMessage(error)}` }));
	}
}

export function setCanceledPageList(cancelState: PageListCancelState): void {
	setObjectPage((current) => canceledPageListObjectPage(current, cancelState));
}

function showStalePrefixRefreshStatus(options: RegionRetryOptions): boolean {
	if (!options.source || isActiveDialogSource(getRendererActiveTab(), options.source)) {
		return false;
	}
	setObjectPage((current) => stalePrefixRefreshObjectPage(current, options.staleStatus));
	return true;
}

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
	const status = rowSoftCeilingReachedStatus(current.rows.length);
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
		? rowSoftCeilingReachedStatus(rows.length)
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

export function prefixPrefetchFailureState(error: unknown): PrefixListFailureState {
	const normalized = normalizedProviderError(error);
	return {
		normalized,
		status:
			"Couldn't load more objects: " +
			(normalized?.message ?? (error instanceof Error ? error.message : "The request failed.")),
	};
}

export function rowSoftCeilingReachedStatus(rowCount: number): string {
	return `Loaded ${formatCount(rowCount)} rows; row soft ceiling reached.`;
}

export function prefixRefreshOptions(tab: BrowseTabState, options: RegionRetryOptions): RegionRetryOptions {
	return {
		...options,
		source: options.source ?? dialogSourceFromTab(tab),
	};
}

export function loadingPrefixObjectPage(current: ObjectPageState): ObjectPageState {
	return {
		...current,
		continuationMessage: undefined,
		continuationStatus: undefined,
		loading: true,
		status: current.loading && current.status === LOADING_PREFIX_STATUS ? current.status : REFRESHING_OBJECTS_STATUS,
	};
}

export function refreshedPrefixObjectPage(result: ListPrefixResult, reachedCeiling: boolean): ObjectPageState {
	const status = reachedCeiling ? rowSoftCeilingReachedStatus(result.rows.length) : result.statusMessage;
	return {
		rows: result.rows,
		continuationToken: result.continuationToken,
		continuationMessage: result.isTruncated ? status : undefined,
		continuationStatus: reachedCeiling ? "row-ceiling" : undefined,
		isTruncated: result.isTruncated,
		loading: false,
		status,
		fullyLoaded: !result.isTruncated,
	};
}

export function refreshedPrefixTab(tab: BrowseTabState): BrowseTabState {
	return {
		...tab,
		loaded: true,
		selectedKeys: [],
		selectedRowIds: [],
	};
}

export function restoredPrefixTab(tab: BrowseTabState, rows: ObjectRow[]): BrowseTabState {
	const selectedRows = selectedRowsForTab(tab, rows);
	return {
		...tab,
		loaded: true,
		selectedKeys: uniqueStrings(selectedRows.map((row) => row.key)),
		selectedRowIds: selectedRows.map((row) => row.id),
	};
}

export function prefixStateUpdateFailedObjectPage(
	current: ObjectPageState,
	error: unknown,
	operation: "prefix" | "refresh" = "prefix",
): ObjectPageState {
	return {
		...current,
		loading: false,
		status: `${operation === "refresh" ? "Refresh" : "Prefix"} state update failed: ${userActionErrorMessage(error)}`,
	};
}

export function prefixRefreshFailureState(error: unknown): PrefixListFailureState {
	const normalized = normalizedProviderError(error);
	return {
		normalized,
		status: normalized?.message ?? (error instanceof Error ? error.message : "Refresh failed."),
	};
}
