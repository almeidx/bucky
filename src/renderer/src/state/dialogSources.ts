import type { AppState, BrowseTabState, ConnectionId } from "../../../shared/types.js";

// A source records where a tab was when an action or dialog started. Whatever
// runs later on its behalf compares the source with the tab again and stops
// once the user has moved on.

/** The location of any tab, whatever it was showing. */
export interface ConnectionSelectionSource {
	tabId: BrowseTabState["id"];
	connectionId?: ConnectionId;
	bucket?: string;
	prefix: string;
}

/** The location of a tab that had a connection. */
export interface BucketSelectionSource extends ConnectionSelectionSource {
	connectionId: ConnectionId;
}

/** The location of a tab that was showing a bucket listing. */
export interface DialogSource extends BucketSelectionSource {
	bucket: string;
}

/**
 * A tab and its connection, without a location: it stays current while the
 * tab moves between that connection's buckets and prefixes.
 */
export interface ConnectionDialogSource {
	tabId: BrowseTabState["id"];
	connectionId: ConnectionId;
}

export type CopyContextSource = DialogSource | ConnectionDialogSource;

export function connectionSelectionSourceFromTab(tab?: BrowseTabState): ConnectionSelectionSource | undefined {
	return tab && { tabId: tab.id, connectionId: tab.connectionId, bucket: tab.bucket, prefix: tab.prefix };
}

export function bucketSelectionSourceFromTab(tab?: BrowseTabState): BucketSelectionSource | undefined {
	const source = connectionSelectionSourceFromTab(tab);
	return source && hasConnection(source) ? source : undefined;
}

export function dialogSourceFromTab(tab?: BrowseTabState): DialogSource | undefined {
	const source = connectionSelectionSourceFromTab(tab);
	return source && hasConnection(source) && hasBucket(source) ? source : undefined;
}

export function connectionDialogSourceFromTab(tab?: BrowseTabState): ConnectionDialogSource | undefined {
	return tab?.connectionId ? { tabId: tab.id, connectionId: tab.connectionId } : undefined;
}

function hasConnection(source: ConnectionSelectionSource): source is BucketSelectionSource {
	return Boolean(source.connectionId);
}

function hasBucket(source: BucketSelectionSource): source is DialogSource {
	return Boolean(source.bucket);
}

export function isSameDialogSource(left: ConnectionSelectionSource, right: ConnectionSelectionSource): boolean {
	return (
		left.tabId === right.tabId &&
		left.connectionId === right.connectionId &&
		left.bucket === right.bucket &&
		left.prefix === right.prefix
	);
}

/** Whether `tab` is still at the location `source` recorded. */
export function isActiveDialogSource(tab: BrowseTabState | undefined, source: ConnectionSelectionSource): boolean {
	const location = connectionSelectionSourceFromTab(tab);
	return location !== undefined && isSameDialogSource(location, source);
}

export function isActiveConnectionDialogSource(
	tab: BrowseTabState | undefined,
	source: ConnectionDialogSource,
): boolean {
	return tab?.id === source.tabId && tab.connectionId === source.connectionId;
}

export function isActiveCopyContextSource(tab: BrowseTabState | undefined, source: CopyContextSource): boolean {
	return "bucket" in source ? isActiveDialogSource(tab, source) : isActiveConnectionDialogSource(tab, source);
}

export function areBrowseTabsSameLocation(left?: BrowseTabState, right?: BrowseTabState): boolean {
	const leftLocation = connectionSelectionSourceFromTab(left);
	const rightLocation = connectionSelectionSourceFromTab(right);
	return leftLocation && rightLocation
		? isSameDialogSource(leftLocation, rightLocation)
		: leftLocation === rightLocation;
}

// The same questions asked of a snapshot the main process returned, whose
// active tab may already differ from the one the renderer shows.

export function isActiveDialogSourceInState(state: AppState, source: ConnectionSelectionSource): boolean {
	return isActiveDialogSource(activeTabInState(state), source);
}

export function isActiveConnectionDialogSourceInState(state: AppState, source: ConnectionDialogSource): boolean {
	return isActiveConnectionDialogSource(activeTabInState(state), source);
}

/** Whether the tab `source` came from now shows `connectionId` with no bucket chosen. */
export function isConnectionSelectionTargetInState(
	state: AppState,
	source: ConnectionSelectionSource,
	connectionId: ConnectionId,
): boolean {
	return isActiveDialogSource(activeTabInState(state), { tabId: source.tabId, connectionId, prefix: "" });
}

export function isTabActivationTargetInState(state: AppState, target: BrowseTabState): boolean {
	return areBrowseTabsSameLocation(activeTabInState(state), target);
}

function activeTabInState(state: AppState): BrowseTabState | undefined {
	return state.tabs.find((tab) => tab.id === state.activeTabId);
}
