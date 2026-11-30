import { createDefaultTab } from "../../../../../shared/modelDefaults.js";
import { parentPrefixFor } from "../../../../../shared/modelPathHelpers.js";
import type {
	AppState,
	BrowseLocation,
	BrowseTabState,
	BucketSummary,
	ConnectionId,
	ObjectRow,
} from "../../../../../shared/types.js";
import { buckyApi } from "../../../app/buckyApi.js";
import { userActionErrorMessage } from "../../../app/state/appErrorState.js";
import { onAppSessionReset } from "../../../state/appSession.js";
import {
	historyForDestination,
	historyMouseDirection,
	locationFromTab,
	trimNavigationHistory,
} from "../../../state/browseTabNavigationHelpers.js";
import { isActiveDialogSource } from "../../../state/dialogSourceActiveGuards.js";
import { dialogSourceFromTab } from "../../../state/dialogSourceFactories.js";
import type { ConnectionDialogSource, DialogSource } from "../../../state/dialogSources.js";
import { isActiveDialogSourceInState } from "../../../state/dialogSourceStateGuards.js";
import { setObjectPage } from "../../../state/objectPageStore.js";
import { applyTabState, getRendererActiveTab } from "../../../state/rendererSnapshotStore.js";
import { clearBrowserSelection, shouldIgnoreHistoryMouseNavigation } from "../cleanup/browserCleanup.js";
import { enqueueTabWrite } from "../view-state/viewState.js";

export const STALE_PREFIX_NAVIGATION_STATUS = "Navigation context changed. Repeat the navigation to continue.";

export type BrowserNavigationDirection = "back" | "forward";

/**
 * Actions owned by the listing, bucket-list and preview features, passed in by
 * the caller until those features export them as module functions.
 */
export interface BrowserNavigationInjected {
	loadBucketsWithVisibleBucket: (
		connectionId: ConnectionId,
		bucket: string,
		status: BucketSummary["status"],
		options: { source: ConnectionDialogSource },
	) => Promise<void>;
	previewObject: (key: string) => Promise<void>;
	refreshPrefix: (tab: BrowseTabState, options: { source?: DialogSource; staleStatus: string }) => Promise<void>;
}

const NAVIGATION_FAILURE_LABEL = "Navigation update failed";

export async function navigateHistory(
	direction: BrowserNavigationDirection,
	{
		loadBucketsWithVisibleBucket,
		refreshPrefix,
	}: Pick<BrowserNavigationInjected, "loadBucketsWithVisibleBucket" | "refreshPrefix">,
): Promise<void> {
	const tab = getRendererActiveTab();
	const source = dialogSourceFromTab(tab);
	const target = tab && historyNavigationTarget(tab, direction);
	if (!tab || !source || !target) {
		return;
	}
	if (!(await updateNavigationState(source, target.tab, NAVIGATION_FAILURE_LABEL))) {
		return;
	}
	clearBrowserSelection();
	const { destination } = target;
	if (destination.bucket !== tab.bucket) {
		await loadBucketsWithVisibleBucket(destination.connectionId, destination.bucket, "unverified", {
			source: { tabId: source.tabId, connectionId: destination.connectionId },
		});
	}
	await refreshPrefix(target.tab, {
		source: dialogSourceFromTab(target.tab),
		staleStatus: STALE_PREFIX_NAVIGATION_STATUS,
	});
}

export async function navigateUp(injected: Pick<BrowserNavigationInjected, "refreshPrefix">): Promise<void> {
	const tab = getRendererActiveTab();
	if (!tab?.prefix) {
		return;
	}
	await navigateFromTab(tab, prefixNavigationTab(tab, parentPrefixFor(tab.prefix)), injected);
}

/** Opens a folder row in the active tab, or previews an object row. */
export async function openRow(
	row: ObjectRow,
	{ previewObject, refreshPrefix }: Pick<BrowserNavigationInjected, "previewObject" | "refreshPrefix">,
): Promise<void> {
	const tab = getRendererActiveTab();
	if (!tab) {
		return;
	}
	if (row.type === "prefix") {
		await navigateFromTab(tab, prefixNavigationTab(tab, row.key), { refreshPrefix });
		return;
	}
	await previewObject(row.key);
}

export async function openFolderInNewTab(
	row: ObjectRow,
	injected: Pick<BrowserNavigationInjected, "refreshPrefix">,
): Promise<void> {
	const tab = getRendererActiveTab();
	if (!tab || row.type !== "prefix") {
		return;
	}
	await navigateFromTab(
		tab,
		{ ...createDefaultTab(), connectionId: tab.connectionId, bucket: tab.bucket, prefix: row.key },
		injected,
		"Open folder in new tab failed",
	);
}

async function navigateFromTab(
	tab: BrowseTabState,
	nextTab: BrowseTabState,
	{ refreshPrefix }: Pick<BrowserNavigationInjected, "refreshPrefix">,
	failureLabel = NAVIGATION_FAILURE_LABEL,
): Promise<void> {
	const source = dialogSourceFromTab(tab);
	if (!source || !(await updateNavigationState(source, nextTab, failureLabel))) {
		return;
	}
	clearBrowserSelection();
	await refreshPrefix(nextTab, {
		source: dialogSourceFromTab(nextTab),
		staleStatus: STALE_PREFIX_NAVIGATION_STATUS,
	});
}

/**
 * Persists `target` as the active tab once earlier tab writes have settled,
 * unless the tab stopped matching `source` in the meantime. Reports a stale or
 * refused navigation in the object-page status and resolves false.
 */
function updateNavigationState(source: DialogSource, target: BrowseTabState, failureLabel: string): Promise<boolean> {
	const targetSource = dialogSourceFromTab(target);
	if (!targetSource) {
		return Promise.resolve(false);
	}
	return enqueueTabWrite(async () => {
		if (!isActiveDialogSource(getRendererActiveTab(), source)) {
			showStalePrefixNavigationStatus();
			return false;
		}
		let state: AppState;
		try {
			state = await buckyApi().updateTab(target);
		} catch (error) {
			if (!isActiveDialogSource(getRendererActiveTab(), source)) {
				showStalePrefixNavigationStatus();
				return false;
			}
			setObjectPage((current) => ({ ...current, status: `${failureLabel}: ${userActionErrorMessage(error)}` }));
			return false;
		}
		if (!isActiveDialogSource(getRendererActiveTab(), source) || !isActiveDialogSourceInState(state, targetSource)) {
			showStalePrefixNavigationStatus();
			return false;
		}
		setObjectPage({
			rows: [],
			isTruncated: false,
			loading: true,
			status: "Loading prefix.",
			transition: "navigation",
			fullyLoaded: false,
		});
		applyTabState(state);
		return true;
	});
}

function showStalePrefixNavigationStatus(): void {
	setObjectPage((current) => ({ ...current, loading: false, status: STALE_PREFIX_NAVIGATION_STATUS }));
}

function prefixNavigationTab(tab: BrowseTabState, prefix: string): BrowseTabState {
	return {
		...tab,
		prefix,
		sort: undefined,
		selectedKeys: [],
		selectedRowIds: [],
		loaded: false,
		...historyForDestination(tab, { connectionId: tab.connectionId, bucket: tab.bucket, prefix }),
	};
}

interface HistoryNavigationTarget {
	destination: BrowseLocation & { connectionId: ConnectionId; bucket: string };
	tab: BrowseTabState;
}

function historyNavigationTarget(
	tab: BrowseTabState,
	direction: BrowserNavigationDirection,
): HistoryNavigationTarget | undefined {
	const back = tab.historyBack ?? [];
	const forward = tab.historyForward ?? [];
	const destination = direction === "back" ? back.at(-1) : forward.at(-1);
	if (!destination?.connectionId || !destination.bucket) {
		return undefined;
	}
	const current = locationFromTab(tab);
	return {
		destination: {
			connectionId: destination.connectionId,
			bucket: destination.bucket,
			prefix: destination.prefix,
		},
		tab: {
			...tab,
			connectionId: destination.connectionId,
			bucket: destination.bucket,
			prefix: destination.prefix,
			sort: undefined,
			selectedKeys: [],
			selectedRowIds: [],
			loaded: false,
			historyBack: direction === "back" ? back.slice(0, -1) : trimNavigationHistory([...back, current]),
			historyForward: direction === "back" ? trimNavigationHistory([...forward, current]) : forward.slice(0, -1),
		},
	};
}

export interface HistoryMouseEvent {
	button: number;
	timeStamp: number;
	preventDefault: () => void;
}

// One press of a mouse back/forward button reaches the window as both a
// `mouseup` and an `auxclick`; the second event inside this window is dropped.
const HISTORY_MOUSE_DUPLICATE_WINDOW_MS = 250;

let lastHistoryMouseEvent: { button: number; timeStamp: number } | undefined;

onAppSessionReset(() => {
	lastHistoryMouseEvent = undefined;
});

/** Keeps the back/forward mouse buttons from triggering the embedded browser's own history navigation. */
export function suppressNativeHistoryNavigation(event: HistoryMouseEvent): void {
	if (historyMouseDirection(event.button)) {
		event.preventDefault();
	}
}

/**
 * Navigates tab history for a back/forward mouse button event.
 * `navigate` is `navigateHistory` with its injected actions already supplied.
 */
export function navigateFromMouseButton(
	event: HistoryMouseEvent,
	navigate: (direction: BrowserNavigationDirection) => void | Promise<void>,
): void {
	const direction = historyMouseDirection(event.button);
	if (!direction) {
		return;
	}
	event.preventDefault();
	if (shouldIgnoreHistoryMouseNavigation()) {
		return;
	}
	if (
		lastHistoryMouseEvent?.button === event.button &&
		Math.abs(event.timeStamp - lastHistoryMouseEvent.timeStamp) < HISTORY_MOUSE_DUPLICATE_WINDOW_MS
	) {
		return;
	}
	lastHistoryMouseEvent = { button: event.button, timeStamp: event.timeStamp };
	void navigate(direction);
}
