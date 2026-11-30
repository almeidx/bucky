import type { MouseEvent } from "react";
import { createDefaultTab } from "../../../../shared/modelDefaults.js";
import type { AppState, BrowseTabState, BucketSummary, ConnectionId } from "../../../../shared/types.js";
import { invalidateBucketListLoad, loadBuckets } from "../../app/buckets/bucketList.js";
import { buckyApi } from "../../app/buckyApi.js";
import { refreshPrefix } from "../../app/prefixes/prefixListing.js";
import {
	beginTabActivationRequest,
	invalidateDirectJumpRequest,
	invalidateLoadAllRequest,
	invalidatePageListRequest,
	isCurrentTabActivationRequest,
} from "../../app/request-guards/requestGuards.js";
import { userActionErrorMessage } from "../../app/state/appErrorState.js";
import { type OpeningBucketTarget, setOpeningBucket, setSwitchingConnectionId } from "../../state/appUiStore.js";
import { setBuckets } from "../../state/bucketListStore.js";
import { showBucketContextMenu } from "../../state/contextMenuStore.js";
import {
	isActiveBucketSelectionSource,
	isActiveConnectionDialogSource,
	isActiveConnectionSelectionSource,
} from "../../state/dialogSourceActiveGuards.js";
import {
	bucketSelectionSourceFromTab,
	connectionDialogSourceFromTab,
	connectionSelectionSourceFromTab,
} from "../../state/dialogSourceFactories.js";
import {
	isActiveConnectionDialogSourceInState,
	isConnectionSelectionTargetInState,
	isTabActivationTargetInState,
} from "../../state/dialogSourceStateGuards.js";
import { areBrowseTabsSameLocation } from "../../state/dialogValueComparisons.js";
import { type ObjectPageState, setObjectPage } from "../../state/objectPageStore.js";
import { closeOverlayNavigation } from "../../state/overlayNavigationStore.js";
import { applyTabState, getRendererActiveTab } from "../../state/rendererSnapshotStore.js";
import { clearTabDetailState } from "../browser/cleanup/browserCleanup.js";
import {
	activatingTabObjectPageState,
	staleTabActivationObjectPageState,
	tabShellObjectPageState,
} from "./tabLifecycle.js";

const BUCKET_SELECTION_CHANGED_STATUS = "Bucket selection changed. Select the bucket again to open it.";
// Where a bucket menu opens when its event carries no pointer position.
const POSITIONLESS_BUCKET_CONTEXT_MENU_INSET = 24;
const CONNECTION_SELECTION_CHANGED_STATUS = "Connection selection changed. Select the connection again to open it.";

interface BucketSelectionOptions {
	/** Runs once the selection is known to apply, before the bucket's listing loads. */
	onAccepted?: () => void;
}

/** Points the active tab at another connection, with no bucket chosen, and lists that connection's buckets. */
export async function selectConnection(connectionId: ConnectionId): Promise<void> {
	const activeTab = getRendererActiveTab();
	if (activeTab?.connectionId === connectionId) {
		return;
	}
	const source = connectionSelectionSourceFromTab(activeTab);
	const requestId = beginTabActivationRequest();
	invalidateListingRequests();
	invalidateBucketListLoad();
	setOpeningBucket(undefined);
	setSwitchingConnectionId(connectionId);
	const clearSwitchingConnection = (): void => {
		setSwitchingConnectionId((current) => (current === connectionId ? undefined : current));
	};
	const nextTab = connectionShellTabForSelection(activeTab, connectionId);
	let state: AppState;
	try {
		state = await buckyApi().updateTab(nextTab);
	} catch (error) {
		if (isCurrentTabActivationRequest(requestId)) {
			setObjectPage((current) => ({
				...current,
				status: `Connection switch failed: ${userActionErrorMessage(error)}`,
			}));
			clearSwitchingConnection();
		}
		return;
	}
	if (!isCurrentTabActivationRequest(requestId)) {
		return;
	}
	const latestTab = getRendererActiveTab();
	if (
		source &&
		(!isConnectionSelectionTargetInState(state, source, connectionId) ||
			(!isActiveConnectionSelectionSource(latestTab, source) &&
				!isTabAtBucketRoot(latestTab, source.tabId, connectionId, undefined)))
	) {
		setObjectPage((current) => ({ ...current, loading: false, status: CONNECTION_SELECTION_CHANGED_STATUS }));
		clearSwitchingConnection();
		return;
	}
	applyTabState(state);
	clearTabDetailState();
	setBuckets([]);
	setObjectPage(tabShellObjectPageState(nextTab));
	clearSwitchingConnection();
	await loadBuckets(connectionId, { source: { tabId: nextTab.id, connectionId } });
}

/** Points the active tab at the root of `bucket` on its connection and loads the listing. */
export async function chooseBucket(bucket: string, options?: BucketSelectionOptions): Promise<void> {
	const activeTab = getRendererActiveTab();
	const source = bucketSelectionSourceFromTab(activeTab);
	if (!source || !activeTab) {
		return;
	}
	const requestId = beginTabActivationRequest();
	const openingTarget: OpeningBucketTarget = { bucket, connectionId: source.connectionId, tabId: source.tabId };
	const clearOpeningBucket = (): void => {
		setOpeningBucket((current) => (current === openingTarget ? undefined : current));
	};
	invalidateListingRequests();
	setOpeningBucket(openingTarget);
	setObjectPage((current) => ({ ...current, loading: true, status: "Opening bucket." }));
	let state: AppState;
	try {
		state = await buckyApi().updateTab(bucketRootTabForSelection(activeTab, bucket));
	} catch (error) {
		if (isCurrentTabActivationRequest(requestId)) {
			setObjectPage((current) => ({
				...current,
				loading: false,
				status: `Bucket selection failed: ${userActionErrorMessage(error)} Select the bucket again to retry.`,
			}));
		}
		clearOpeningBucket();
		return;
	}
	if (!isCurrentTabActivationRequest(requestId)) {
		clearOpeningBucket();
		return;
	}
	const latestTab = getRendererActiveTab();
	if (
		(!isActiveBucketSelectionSource(latestTab, source) &&
			!isTabAtBucketRoot(latestTab, source.tabId, source.connectionId, bucket)) ||
		!isActiveConnectionDialogSourceInState(state, source)
	) {
		setObjectPage((current) => ({ ...current, loading: false, status: BUCKET_SELECTION_CHANGED_STATUS }));
		clearOpeningBucket();
		return;
	}
	const tab = state.tabs.find((item) => item.id === source.tabId);
	if (tab?.connectionId) {
		setObjectPage(activatingTabObjectPageState());
	}
	applyTabState(state);
	clearTabDetailState();
	clearOpeningBucket();
	options?.onAccepted?.();
	if (tab?.connectionId) {
		await refreshPrefix(bucketRootTabForSelection(tab, bucket));
	}
}

/**
 * Opens the root of `bucket` on the active connection in a new tab and loads
 * the listing. The overlay navigation sheet is dismissed first: the new tab is
 * what the user asked to see.
 */
export async function openBucketInNewTab(bucket: string): Promise<void> {
	closeOverlayNavigation();
	const source = connectionDialogSourceFromTab(getRendererActiveTab());
	if (!source) {
		return;
	}
	invalidateListingRequests();
	const requestId = beginTabActivationRequest();
	const nextTab = newBucketRootTab(source.connectionId, bucket);
	setObjectPage((current) => openingBucketNewTabObjectPage(current, bucket));
	let state: AppState;
	try {
		state = await buckyApi().updateTab(nextTab);
	} catch (error) {
		if (isCurrentTabActivationRequest(requestId)) {
			setObjectPage((current) => bucketNewTabFailedObjectPage(current, error));
		}
		return;
	}
	if (!isCurrentTabActivationRequest(requestId)) {
		return;
	}
	const activeTab = getRendererActiveTab();
	if (
		(!isActiveConnectionDialogSource(activeTab, source) && !areBrowseTabsSameLocation(activeTab, nextTab)) ||
		!isTabActivationTargetInState(state, nextTab)
	) {
		setObjectPage(staleTabActivationObjectPageState);
		return;
	}
	setObjectPage(activatingTabObjectPageState());
	applyTabState(state);
	clearTabDetailState();
	await refreshPrefix(nextTab);
}

export function openBucketContextMenu(bucket: BucketSummary, event: MouseEvent): void {
	if (event.currentTarget instanceof HTMLElement) {
		event.currentTarget.focus({ preventScroll: true });
	}
	event.preventDefault();
	event.stopPropagation();
	const source = connectionDialogSourceFromTab(getRendererActiveTab());
	if (source) {
		showBucketContextMenu({
			x: event.clientX || POSITIONLESS_BUCKET_CONTEXT_MENU_INSET,
			y: event.clientY || POSITIONLESS_BUCKET_CONTEXT_MENU_INSET,
			bucket,
			source,
			triggerId: bucket.name,
		});
	}
}

/** A middle click on a bucket opens it in a new tab; other buttons are left to their default handling. */
export function openBucketFromAuxClick(bucket: string, event: MouseEvent): void {
	if (event.button !== 1) {
		return;
	}
	void openBucketInNewTab(bucket);
	event.preventDefault();
	event.stopPropagation();
}

function invalidateListingRequests(): void {
	invalidateDirectJumpRequest();
	invalidatePageListRequest();
	invalidateLoadAllRequest();
}

// A selection's snapshot can land before its `updateTab` response does. The
// active tab then no longer matches where the selection started, but it is
// already where the selection leads, so the response still applies.
function isTabAtBucketRoot(
	tab: BrowseTabState | undefined,
	tabId: BrowseTabState["id"],
	connectionId: ConnectionId,
	bucket: string | undefined,
): boolean {
	return (
		tab !== undefined &&
		tab.id === tabId &&
		tab.connectionId === connectionId &&
		tab.bucket === bucket &&
		tab.prefix === ""
	);
}

/** The status a failed or superseded bucket selection left behind, for the sidebar to offer a retry; else undefined. */
export function bucketSelectionRetryStatus(status: string): string | undefined {
	return status.startsWith("Bucket selection failed:") || status === BUCKET_SELECTION_CHANGED_STATUS
		? status
		: undefined;
}

export function bucketNewTabFailedObjectPage(current: ObjectPageState, error: unknown): ObjectPageState {
	return {
		...current,
		status: `Open bucket in new tab failed: ${userActionErrorMessage(error)}`,
	};
}

export function openingBucketNewTabObjectPage(current: ObjectPageState, bucket: string): ObjectPageState {
	return {
		...current,
		status: `Opening s3://${bucket}/ in a new tab.`,
	};
}

export function connectionShellTabForSelection(
	currentTab: BrowseTabState | undefined,
	connectionId: ConnectionId,
): BrowseTabState {
	return {
		...(currentTab ?? createDefaultTab()),
		connectionId,
		bucket: undefined,
		prefix: "",
		filterText: "",
		sort: undefined,
		selectedKeys: [],
		selectedRowIds: [],
		loaded: false,
		historyBack: [],
		historyForward: [],
	};
}

export function bucketRootTabForSelection(tab: BrowseTabState, bucket: string): BrowseTabState {
	return {
		...tab,
		bucket,
		prefix: "",
		filterText: "",
		sort: undefined,
		selectedKeys: [],
		selectedRowIds: [],
		loaded: false,
		historyBack: [],
		historyForward: [],
	};
}

export function newBucketRootTab(connectionId: ConnectionId, bucket: string): BrowseTabState {
	return {
		...createDefaultTab(),
		connectionId,
		bucket,
		prefix: "",
	};
}
