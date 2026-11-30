import type { AppState, BrowseTabState, ConnectionId, RendererSnapshot } from "../../../../shared/types.js";
import { clearBrowserSelection } from "../../components/browser/cleanup/browserCleanup.js";
import { updateActiveTab } from "../../components/browser/view-state/viewState.js";
import { setBuckets } from "../../state/bucketListStore.js";
import { isActiveConnectionSelectionSource } from "../../state/dialogSourceActiveGuards.js";
import { connectionSelectionSourceFromTab } from "../../state/dialogSourceFactories.js";
import type { ConnectionSelectionSource } from "../../state/dialogSources.js";
import { getDialogState, setDialog } from "../../state/dialogStore.js";
import { type ObjectPageState, setObjectPage } from "../../state/objectPageStore.js";
import { applyConfigSnapshot, getRendererActiveTab, setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { invalidateBucketListLoad } from "../buckets/bucketList.js";
import { buckyApi } from "../buckyApi.js";
import { userActionErrorMessage } from "../state/appErrorState.js";

export const STALE_CONNECTION_REMOVAL_CLEANUP_STATUS = "Tab context changed. Repeat the tab action to continue.";

export type ConnectionRemovalFollowUp =
	| { kind: "leave-current" }
	| { kind: "select-fallback"; connectionId: ConnectionId }
	| { kind: "clear-active" };

export interface ConnectionRemovalFollowUpInput {
	activeTab?: BrowseTabState;
	connections: RendererSnapshot["config"]["connections"];
	removedConnectionId: ConnectionId;
	source?: ConnectionSelectionSource;
}

/**
 * Removes the connection named by the open confirmation dialog. When the
 * active tab was browsing it, the tab moves to the first remaining connection
 * through `selectConnection`, or is emptied when none remains.
 */
export async function confirmRemoveConnection(
	selectConnection: (connectionId: ConnectionId) => Promise<void>,
): Promise<void> {
	const dialog = getDialogState();
	if (dialog.kind !== "confirm-remove-connection") {
		return;
	}
	const connection = dialog.connection;
	try {
		const next = await buckyApi().removeConnection(connection.id);
		const followUp = connectionRemovalFollowUp({
			activeTab: getRendererActiveTab(),
			connections: next.config.connections,
			removedConnectionId: connection.id,
			source: dialog.source,
		});
		applyConfigSnapshot(next);
		setDialog({ kind: "none" });
		if (followUp.kind === "select-fallback") {
			await selectConnection(followUp.connectionId);
		} else if (followUp.kind === "clear-active") {
			await clearActiveConnectionSelection();
		}
	} catch (error) {
		const failure = `Connection removal failed: ${userActionErrorMessage(error)}`;
		setObjectPage((current) => ({ ...current, status: failure }));
		setDialog((current) => (current.kind === "confirm-remove-connection" ? { ...current, error: failure } : current));
	}
}

export function connectionRemovalFollowUp({
	activeTab,
	connections,
	removedConnectionId,
	source,
}: ConnectionRemovalFollowUpInput): ConnectionRemovalFollowUp {
	const shouldReplaceActiveConnection = source
		? source.connectionId === removedConnectionId && isActiveConnectionSelectionSource(activeTab, source)
		: activeTab?.connectionId === removedConnectionId;
	if (!shouldReplaceActiveConnection) {
		return { kind: "leave-current" };
	}
	const fallbackConnection = connections[0];
	return fallbackConnection
		? { kind: "select-fallback", connectionId: fallbackConnection.id }
		: { kind: "clear-active" };
}

export function clearedConnectionSelectionPatch(): Partial<BrowseTabState> {
	return {
		connectionId: undefined,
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

export function appStateWithClearedActiveTab(state: AppState, patch: Partial<BrowseTabState>): AppState {
	return {
		...state,
		tabs: state.tabs.map((item) => (item.id === state.activeTabId ? { ...item, ...patch } : item)),
	};
}

export function clearedConnectionObjectPage(status: string): ObjectPageState {
	return {
		rows: [],
		isTruncated: false,
		loading: false,
		status,
		fullyLoaded: false,
	};
}

// The last connection is gone: the active tab stops pointing at it. When the
// main process refuses to persist that, the tab is still emptied locally so the
// window does not keep browsing a connection that no longer exists.
async function clearActiveConnectionSelection(): Promise<void> {
	const reset = clearedConnectionSelectionPatch();
	let status = "Choose a connection.";
	const source = connectionSelectionSourceFromTab(getRendererActiveTab());
	try {
		const updated = await updateActiveTab(reset, source ? { source } : {});
		if (!updated) {
			return;
		}
	} catch (error) {
		if (source && !isActiveConnectionSelectionSource(getRendererActiveTab(), source)) {
			setObjectPage((current) => ({
				...current,
				loading: false,
				status: STALE_CONNECTION_REMOVAL_CLEANUP_STATUS,
			}));
			return;
		}
		status = `Connection removal cleanup failed: ${userActionErrorMessage(error)}`;
		setRendererSnapshot((current) =>
			current ? { ...current, state: appStateWithClearedActiveTab(current.state, reset) } : current,
		);
	}
	invalidateBucketListLoad();
	clearBrowserSelection();
	setBuckets([]);
	setObjectPage(clearedConnectionObjectPage(status));
}
