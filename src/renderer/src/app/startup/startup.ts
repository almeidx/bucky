import { useEffect } from "react";
import type { BrowseTabState, ObjectRow, RendererSnapshot } from "../../../../shared/types.js";
import { isRowSoftCeilingReached, openRowSoftCeilingDialog } from "../../components/dialogs/rowSoftCeiling.js";
import { onAppSessionReset } from "../../state/appSession.js";
import { setStartupError } from "../../state/appUiStore.js";
import { isActiveDialogSource } from "../../state/dialogSourceActiveGuards.js";
import { connectionDialogSourceFromTab, dialogSourceFromTab } from "../../state/dialogSourceFactories.js";
import type { DialogSource } from "../../state/dialogSources.js";
import { isActiveDialogSourceInState } from "../../state/dialogSourceStateGuards.js";
import { setDialog } from "../../state/dialogStore.js";
import { setObjectPage } from "../../state/objectPageStore.js";
import { applyTabState, getRendererActiveTab, setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { setReports, setTransfers } from "../../state/transferActivityStore.js";
import { loadBuckets, loadBucketsWithVisibleBucket } from "../buckets/bucketList.js";
import { buckyApi } from "../buckyApi.js";
import { setCanceledPageList } from "../prefixes/prefixListing.js";
import {
	prefixStateUpdateFailedObjectPage,
	refreshedPrefixObjectPage,
	restoredPrefixTab,
} from "../prefixes/prefixRefreshState.js";
import { regionAdoptionPromptState } from "../region-adoption/regionAdoptionPromptState.js";
import {
	beginPageListRequest,
	createCounterRequestGuards,
	finishPageListRequest,
	isCurrentPageListRequest,
	type PageListCancelState,
} from "../request-guards/requestGuards.js";
import { userActionErrorMessage } from "../state/appErrorState.js";

const startupSnapshotRequests = createCounterRequestGuards();

// Invalidated rather than zeroed: a load still in flight when the session ends
// must not match the id the next session's first load is given.
onAppSessionReset(startupSnapshotRequests.invalidateRequest);

/**
 * Loads the first snapshot, then keeps the stores in step with what the main
 * process pushes. It belongs to the app root rather than the workspace, so the
 * listeners are registered while the boot screen is up.
 */
export function useStartupSnapshotListeners(): void {
	useEffect(() => {
		let subscribed = true;
		void loadInitialSnapshot();
		const api = buckyApi();
		const unsubscribeTransfers = api.onTransfersChanged((items) => {
			if (subscribed) {
				setTransfers(items);
			}
		});
		const unsubscribeReports = api.onReportsChanged((items) => {
			if (subscribed) {
				setReports(items);
			}
		});
		const unsubscribeSnapshot = api.onSnapshotChanged((next) => {
			if (subscribed) {
				setRendererSnapshot(next);
			}
		});
		return () => {
			subscribed = false;
			startupSnapshotRequests.invalidateRequest();
			unsubscribeTransfers();
			unsubscribeReports();
			unsubscribeSnapshot();
		};
	}, []);
}

/**
 * Fetches the snapshot the app starts from and kicks off the bucket list and
 * prefix load for the restored tab. A failure is reported on the boot screen,
 * which retries by calling this again.
 */
export async function loadInitialSnapshot(): Promise<void> {
	const requestId = startupSnapshotRequests.beginRequest();
	try {
		const next = await buckyApi().snapshot();
		if (!startupSnapshotRequests.isCurrentRequest(requestId)) {
			return;
		}
		setRendererSnapshot(next);
		setStartupError(undefined);
		setTransfers(next.transfers);
		setReports((current) => (current.length > 0 ? current : next.state.recentReports));
		const active = next.state.tabs.find((tab) => tab.id === next.state.activeTabId);
		if (active?.connectionId && active.bucket) {
			void loadBucketsWithVisibleBucket(active.connectionId, active.bucket, "unverified", {
				showErrorNotice: true,
				source: connectionDialogSourceFromTab(active),
			});
			void loadStartupPrefix(active, next);
		} else if (active?.connectionId) {
			void loadBuckets(active.connectionId, { source: connectionDialogSourceFromTab(active) });
		}
	} catch (error) {
		if (!startupSnapshotRequests.isCurrentRequest(requestId)) {
			return;
		}
		setStartupError(userActionErrorMessage(error));
		setObjectPage((current) => ({ ...current, loading: false, status: "Startup failed." }));
	}
}

/**
 * Lists the restored tab's prefix and persists the tab as loaded, judged against
 * `next`, the snapshot startup restored it from. A list failure leaves the page
 * asking for a refresh instead of reporting an error.
 */
export async function loadStartupPrefix(active: BrowseTabState, next: RendererSnapshot): Promise<void> {
	const source = dialogSourceFromTab(active);
	if (!source) {
		return;
	}
	const cancelState = beginPageListRequest("refresh", { allowRefreshSupersession: true });
	setObjectPage((current) => ({ ...current, loading: true, status: "Loading prefix." }));
	try {
		const result = await buckyApi().listPrefix({
			connectionId: source.connectionId,
			bucket: source.bucket,
			prefix: source.prefix,
			requestId: cancelState.requestId,
		});
		if (stopForSettledStartupPrefixLoad(cancelState, source)) {
			return;
		}
		const ceiling = next.config.rowSoftCeiling;
		const reachedCeiling = isRowSoftCeilingReached(result.rows.length, result.isTruncated, ceiling);
		setObjectPage(refreshedPrefixObjectPage(result, reachedCeiling));
		if (reachedCeiling) {
			openRowSoftCeilingDialog(result.rows.length, ceiling);
		}
		await persistStartupPrefixTab(active, result.rows, cancelState, source);
	} catch (error) {
		if (stopForSettledStartupPrefixLoad(cancelState, source)) {
			return;
		}
		const regionPrompt = regionAdoptionPromptState({
			connections: next.config.connections,
			error,
			retryTab: active,
		});
		if (regionPrompt) {
			setDialog(regionPrompt.dialog);
		}
		setObjectPage((current) => ({ ...current, loading: false, status: "Refresh to load." }));
	} finally {
		finishPageListRequest(cancelState);
	}
}

async function persistStartupPrefixTab(
	active: BrowseTabState,
	rows: ObjectRow[],
	cancelState: PageListCancelState,
	source: DialogSource,
): Promise<void> {
	const nextTab = restoredPrefixTab(active, rows);
	if (!isCurrentPageListRequest(cancelState)) {
		return;
	}
	try {
		const state = await buckyApi().updateTab(nextTab);
		if (!isCurrentPageListRequest(cancelState)) {
			return;
		}
		if (cancelState.canceled) {
			setCanceledPageList(cancelState);
			return;
		}
		if (!isActiveDialogSource(getRendererActiveTab(), source) || !isActiveDialogSourceInState(state, source)) {
			showStaleStartupPrefixStatus();
			return;
		}
		applyTabState(state);
	} catch (error) {
		if (!isCurrentPageListRequest(cancelState)) {
			return;
		}
		if (cancelState.canceled) {
			setCanceledPageList(cancelState);
			return;
		}
		setObjectPage((current) => prefixStateUpdateFailedObjectPage(current, error));
	}
}

/** A list response is dropped once its request was superseded, its tab is no longer the active location, or it was canceled. */
function stopForSettledStartupPrefixLoad(cancelState: PageListCancelState, source: DialogSource): boolean {
	if (!isCurrentPageListRequest(cancelState)) {
		return true;
	}
	if (!isActiveDialogSource(getRendererActiveTab(), source)) {
		showStaleStartupPrefixStatus();
		return true;
	}
	if (cancelState.canceled) {
		setCanceledPageList(cancelState);
		return true;
	}
	return false;
}

function showStaleStartupPrefixStatus(): void {
	setObjectPage((current) => ({
		...current,
		loading: false,
		status: "Tab activation changed. Select the tab again to load it.",
	}));
}
