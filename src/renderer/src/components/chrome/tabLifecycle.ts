import { useSelector } from "@tanstack/react-store";
import type { MouseEvent } from "react";
import { toast } from "sonner";
import { createDefaultTab } from "../../../../shared/modelDefaults.js";
import type { AppState, BrowseTabState, TabId } from "../../../../shared/types.js";
import { invalidateBucketListLoad, loadBuckets } from "../../app/buckets/bucketList.js";
import { buckyApi } from "../../app/buckyApi.js";
import { refreshPrefix } from "../../app/prefixes/prefixListing.js";
import { beginTabActivationRequest, isCurrentTabActivationRequest } from "../../app/request-guards/requestGuards.js";
import { userActionErrorMessage } from "../../app/state/appErrorState.js";
import { onAppSessionReset, sessionStore } from "../../state/appSession.js";
import { setOpeningBucket } from "../../state/appUiStore.js";
import { shellStatusForTab } from "../../state/browseTabNavigationHelpers.js";
import { setBuckets } from "../../state/bucketListStore.js";
import { closeContextMenus } from "../../state/contextMenuStore.js";
import { isActiveConnectionSelectionSource } from "../../state/dialogSourceActiveGuards.js";
import {
	connectionDialogSourceFromTab,
	connectionSelectionSourceFromTab,
	dialogSourceFromTab,
} from "../../state/dialogSourceFactories.js";
import type { ConnectionSelectionSource } from "../../state/dialogSources.js";
import { isTabActivationTargetInState } from "../../state/dialogSourceStateGuards.js";
import { areBrowseTabsSameLocation } from "../../state/dialogValueComparisons.js";
import { setPreview } from "../../state/objectDetailsStore.js";
import { setFocusedRowId, setNavigationRowId, setSelectedIndexAnchor } from "../../state/objectListFocusStore.js";
import { type ObjectPageState, setObjectPage } from "../../state/objectPageStore.js";
import { applyTabState, getRendererActiveTab } from "../../state/rendererSnapshotStore.js";
import { clearBrowserSelection, clearInspectorDetails } from "../browser/cleanup/browserCleanup.js";

export const STALE_TAB_ACTIVATION_STATUS = "Tab activation changed. Select the tab again to load it.";
export const STALE_TAB_LIFECYCLE_STATUS = "Tab context changed. Repeat the tab action to continue.";

// What the tab strip shows as in progress: the tab a click is activating and
// whether a new tab is being created.
const tabStripProgressStore = sessionStore(
	{ creatingNewTab: false } as { activatingTabId?: TabId; creatingNewTab: boolean },
	(store) => ({
		setActivatingTabId(activatingTabId: TabId | undefined): void {
			store.setState((state) => (state.activatingTabId === activatingTabId ? state : { ...state, activatingTabId }));
		},
		setCreatingNewTab(creatingNewTab: boolean): void {
			store.setState((state) => (state.creatingNewTab === creatingNewTab ? state : { ...state, creatingNewTab }));
		},
	}),
);

const pendingCloseRequests = new Map<TabId, Promise<void>>();
let newTabRequest: Promise<void> | undefined;
let stripActivationSequence = 0;

onAppSessionReset(() => {
	pendingCloseRequests.clear();
	newTabRequest = undefined;
	stripActivationSequence += 1;
});

export function useActivatingTabId(): TabId | undefined {
	return useSelector(tabStripProgressStore, (state) => state.activatingTabId);
}

export function useCreatingNewTab(): boolean {
	return useSelector(tabStripProgressStore, (state) => state.creatingNewTab);
}

/** Makes `tab` the active tab and loads what it shows: its buckets and, when it has a bucket, its prefix. */
export async function activateTab(tab: BrowseTabState): Promise<void> {
	const source = connectionSelectionSourceFromTab(getRendererActiveTab());
	const requestId = beginTabActivationRequest();
	setOpeningBucket(undefined);
	invalidateBucketListLoad();
	let state: AppState;
	try {
		state = await buckyApi().updateTab(tab);
	} catch (error) {
		if (isCurrentTabActivationRequest(requestId)) {
			setObjectPage((current) => ({ ...current, status: activateTabFailureStatus(error) }));
		}
		return;
	}
	if (!isCurrentTabActivationRequest(requestId)) {
		return;
	}
	if (isStaleActivationResponse({ activeTab: getRendererActiveTab(), source, state, target: tab })) {
		setObjectPage(staleTabActivationObjectPageState);
		return;
	}
	applyTabState(state);
	clearTabDetailState();
	loadTabBuckets(tab);
	if (tab.connectionId && tab.bucket) {
		setObjectPage(activatingTabObjectPageState());
		await refreshPrefix(tab, {
			restoreSelection: !tab.loaded,
			source: dialogSourceFromTab(tab),
			staleStatus: STALE_TAB_ACTIVATION_STATUS,
		});
		return;
	}
	setObjectPage(tabShellObjectPageState(tab));
}

/** Activates a tab picked in the tab strip, which shows that tab as busy until the activation settles. */
export function activateTabFromStrip(tab: BrowseTabState): void {
	stripActivationSequence += 1;
	const sequence = stripActivationSequence;
	tabStripProgressStore.actions.setActivatingTabId(tab.id);
	const finishActivation = (): void => {
		if (stripActivationSequence === sequence) {
			tabStripProgressStore.actions.setActivatingTabId(undefined);
		}
	};
	void activateTab(tab).then(finishActivation, finishActivation);
}

/** Closes a tab. Closing the active tab shows the tab the main process activates in its place. */
export function closeTab(tabToClose: BrowseTabState): Promise<void> {
	const pendingRequest = pendingCloseRequests.get(tabToClose.id);
	if (pendingRequest) {
		return pendingRequest;
	}
	const request = runTabClose(tabToClose).finally(() => {
		if (pendingCloseRequests.get(tabToClose.id) === request) {
			pendingCloseRequests.delete(tabToClose.id);
		}
	});
	pendingCloseRequests.set(tabToClose.id, request);
	return request;
}

export async function closeActiveTab(): Promise<void> {
	const tab = getRendererActiveTab();
	if (tab) {
		await closeTab(tab);
	}
}

export function closeTabFromAuxClick(tabToClose: BrowseTabState, event: MouseEvent): void {
	if (event.button !== 1) {
		return;
	}
	event.preventDefault();
	event.stopPropagation();
	void closeTab(tabToClose);
}

/** Opens a new empty tab. While one is being created, further requests join it instead of creating another. */
export function openNewTab(): Promise<void> {
	if (newTabRequest) {
		return newTabRequest;
	}
	tabStripProgressStore.actions.setCreatingNewTab(true);
	const request = createNewTab().finally(() => {
		if (newTabRequest === request) {
			newTabRequest = undefined;
			tabStripProgressStore.actions.setCreatingNewTab(false);
		}
	});
	newTabRequest = request;
	return request;
}

async function runTabClose(tabToClose: BrowseTabState): Promise<void> {
	const closeContext = tabLifecycleCloseContext(tabToClose, getRendererActiveTab());
	invalidateBucketListLoad();
	let state: AppState;
	try {
		state = await buckyApi().closeTab(tabToClose.id);
	} catch (error) {
		setObjectPage((current) => ({ ...current, status: closeTabFailureStatus(error) }));
		return;
	}
	const next = state.tabs.find((item) => item.id === state.activeTabId);
	if (
		isStaleCloseResponse({
			activeAfterClose: getRendererActiveTab(),
			responseActiveTab: next,
			...closeContext,
		})
	) {
		setObjectPage(staleTabLifecycleObjectPageState);
		return;
	}
	applyTabState(state);
	if (!closeContext.closingActiveTab) {
		closeContextMenus();
		return;
	}
	clearTabDetailState();
	loadTabBuckets(next);
	if (next?.connectionId && next.bucket) {
		await refreshPrefix(next);
		return;
	}
	setObjectPage(tabShellObjectPageState(next));
}

async function createNewTab(): Promise<void> {
	const source = connectionSelectionSourceFromTab(getRendererActiveTab());
	const next = createDefaultTab();
	invalidateBucketListLoad();
	let state: AppState;
	try {
		state = await buckyApi().updateTab(next);
	} catch (error) {
		const status = `New tab failed: ${userActionErrorMessage(error)}`;
		setObjectPage((current) => ({ ...current, status }));
		toast.error(status);
		return;
	}
	if (isStaleActivationResponse({ activeTab: getRendererActiveTab(), source, state, target: next })) {
		setObjectPage(staleTabLifecycleObjectPageState);
		return;
	}
	applyTabState(state);
	setBuckets([]);
	clearBrowserSelection();
	setObjectPage(tabShellObjectPageState(next));
}

/** Drops what belonged to the listing the tab showed before: object details, preview, row focus and open menus. */
export function clearTabDetailState(): void {
	clearInspectorDetails();
	setPreview(undefined);
	setSelectedIndexAnchor(undefined);
	setFocusedRowId(undefined);
	setNavigationRowId(undefined);
	closeContextMenus();
}

function loadTabBuckets(tab: BrowseTabState | undefined): void {
	if (tab?.connectionId) {
		void loadBuckets(tab.connectionId, { source: connectionDialogSourceFromTab(tab) });
	} else {
		setBuckets([]);
	}
}

export function activateTabFailureStatus(error: unknown): string {
	return `Activate tab failed: ${userActionErrorMessage(error)}`;
}

export function closeTabFailureStatus(error: unknown): string {
	return `Close tab failed: ${userActionErrorMessage(error)}`;
}

interface StaleActivationResponseOptions {
	activeTab?: BrowseTabState;
	source?: ConnectionSelectionSource;
	state: AppState;
	target: BrowseTabState;
}

/**
 * Whether the response to activating `target` no longer applies: the active
 * tab left where the request started without arriving at the target (whose
 * snapshot can land before the response does), or the response does not have
 * the target active.
 */
export function isStaleActivationResponse({
	activeTab,
	source,
	state,
	target,
}: StaleActivationResponseOptions): boolean {
	return (
		Boolean(
			source && !isActiveConnectionSelectionSource(activeTab, source) && !areBrowseTabsSameLocation(activeTab, target),
		) || !isTabActivationTargetInState(state, target)
	);
}

export interface TabLifecycleCloseContext {
	activeBeforeClose?: BrowseTabState;
	closingActiveTab: boolean;
	source?: ConnectionSelectionSource;
}

export function tabLifecycleCloseContext(
	tabToClose: BrowseTabState,
	activeBeforeClose?: BrowseTabState,
): TabLifecycleCloseContext {
	const closingActiveTab = activeBeforeClose?.id === tabToClose.id;
	return {
		activeBeforeClose,
		closingActiveTab,
		source: closingActiveTab ? connectionSelectionSourceFromTab(tabToClose) : undefined,
	};
}

interface StaleCloseResponseOptions extends TabLifecycleCloseContext {
	activeAfterClose?: BrowseTabState;
	responseActiveTab?: BrowseTabState;
}

export function isStaleCloseResponse({
	activeAfterClose,
	activeBeforeClose,
	closingActiveTab,
	responseActiveTab,
	source,
}: StaleCloseResponseOptions): boolean {
	if (closingActiveTab) {
		if (areBrowseTabsSameLocation(activeAfterClose, responseActiveTab)) {
			return false;
		}
		return Boolean(source && !isActiveConnectionSelectionSource(activeAfterClose, source));
	}
	return activeAfterClose?.id !== activeBeforeClose?.id;
}

export function staleTabActivationObjectPageState(current: ObjectPageState): ObjectPageState {
	return { ...current, loading: false, status: STALE_TAB_ACTIVATION_STATUS };
}

export function staleTabLifecycleObjectPageState(current: ObjectPageState): ObjectPageState {
	return { ...current, loading: false, status: STALE_TAB_LIFECYCLE_STATUS };
}

export function activatingTabObjectPageState(): ObjectPageState {
	return {
		rows: [],
		isTruncated: false,
		loading: true,
		status: "Loading prefix.",
		fullyLoaded: false,
	};
}

/** The empty listing of a tab with nothing loaded; its status says what the tab still needs. */
export function tabShellObjectPageState(tab: BrowseTabState | undefined): ObjectPageState {
	return {
		rows: [],
		isTruncated: false,
		loading: false,
		status: shellStatusForTab(tab),
		fullyLoaded: false,
	};
}
