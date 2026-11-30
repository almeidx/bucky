import { useEffect } from "react";
import type { BrowseTabState, ObjectRow, RendererSnapshot } from "../../../../shared/types.js";
import { buckyApi } from "../../app/buckyApi.js";
import {
	beginPageListRequest,
	createCounterRequestGuards,
	finishPageListRequest,
	isCurrentPageListRequest,
	type PageListCancelState,
} from "../../app/request-guards/requestGuards.js";
import { userActionErrorMessage } from "../../app/state/appErrorState.js";
import { onAppSessionReset } from "../../state/appSession.js";
import { setStartupError } from "../../state/appUiStore.js";
import {
	connectionDialogSourceFromTab,
	type DialogSource,
	dialogSourceFromTab,
	isActiveDialogSource,
	isActiveDialogSourceInState,
} from "../../state/dialogSources.js";
import { setDialog } from "../../state/dialogStore.js";
import { REFRESH_TO_LOAD_STATUS, setObjectPage } from "../../state/objectPageStore.js";
import { applyTabState, getRendererActiveTab, setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { setReports, setTransfers } from "../../state/transferActivityStore.js";
import { loadBuckets, loadBucketsWithVisibleBucket } from "../buckets/bucketList.js";
import {
	LOADING_PREFIX_STATUS,
	prefixStateUpdateFailedObjectPage,
	refreshedPrefixObjectPage,
	restoredPrefixTab,
	setCanceledPageList,
} from "../listing/prefixes/prefixListing.js";
import { regionAdoptionPromptState } from "../listing/region-adoption/regionAdoptionPromptState.js";
import { isRowSoftCeilingReached, openRowSoftCeilingDialog } from "../listing/row-ceiling/rowSoftCeiling.js";
import { staleTabActivationObjectPageState } from "../tabs/tabLifecycle.js";

const startupSnapshotRequests = createCounterRequestGuards();

// Invalidated rather than zeroed: a load still in flight when the session ends
// must not match the id the next session's first load is given.
onAppSessionReset(startupSnapshotRequests.invalidateRequest);

/** Belongs to the app root rather than the workspace, so the listeners are registered while the boot screen is up. */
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
			void loadBucketsWithVisibleBucket(active.connectionId, active.bucket, {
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

export async function loadStartupPrefix(active: BrowseTabState, next: RendererSnapshot): Promise<void> {
	const source = dialogSourceFromTab(active);
	if (!source) {
		return;
	}
	const cancelState = beginPageListRequest("refresh", { allowRefreshSupersession: true });
	setObjectPage((current) => ({ ...current, loading: true, status: LOADING_PREFIX_STATUS }));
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
		setObjectPage((current) => ({ ...current, loading: false, status: REFRESH_TO_LOAD_STATUS }));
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
			setObjectPage(staleTabActivationObjectPageState);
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

function stopForSettledStartupPrefixLoad(cancelState: PageListCancelState, source: DialogSource): boolean {
	if (!isCurrentPageListRequest(cancelState)) {
		return true;
	}
	if (!isActiveDialogSource(getRendererActiveTab(), source)) {
		setObjectPage(staleTabActivationObjectPageState);
		return true;
	}
	if (cancelState.canceled) {
		setCanceledPageList(cancelState);
		return true;
	}
	return false;
}
