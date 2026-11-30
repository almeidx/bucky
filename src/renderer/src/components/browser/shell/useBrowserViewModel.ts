import { useLayoutEffect, useMemo } from "react";
import { END_OF_PREFIX_STATUS } from "../../../../../shared/constants.js";
import type { BrowseTabState, ConnectionMetadata, ObjectRow } from "../../../../../shared/types.js";
import { isResolvingFieldDirectJumpObjectPage } from "../../../app/direct-jump/directJump.js";
import { REFRESHING_OBJECTS_STATUS } from "../../../app/prefixes/prefixListing.js";
import { selectedRowsForTab } from "../../../app/state/appCollectionState.js";
import { getFilterDraftValue, useFilterDraftValue } from "../../../state/filterDraftStore.js";
import { setNavigationRowId, useNavigationRowId } from "../../../state/objectListFocusStore.js";
import {
	getObjectPage,
	type ObjectPageState,
	REFRESH_TO_LOAD_STATUS,
	useObjectPageState,
} from "../../../state/objectPageStore.js";
import {
	getRendererActiveTab,
	useRendererActiveTab,
	useRendererConnections,
} from "../../../state/rendererSnapshotStore.js";
import { objectRowElementId } from "../object-table/objectTableRowPresentationModel.js";
import type { ObjectTableSortState } from "../object-table/objectTableTypes.js";
import { objectTableSortStateForView, visibleObjectTableRows } from "../object-table/objectTableViewModel.js";
import { objectSelectionNavigationRowId } from "../selection/objectSelectionPlan.js";

export type BrowserEmptyStateModel =
	| {
			description: string;
			kind: "unbound";
			title: string;
	  }
	| {
			description: string;
			kind: "prefix";
	  }
	| {
			description: string;
			kind: "filtered";
			title: string;
	  };

export interface BrowserViewModel {
	activeConnection?: ConnectionMetadata;
	activeRowElementId?: string;
	browserStatusLocation?: string;
	canRefreshEmptyState: boolean;
	emptyState: BrowserEmptyStateModel;
	emptyRefreshLabel: string;
	navigationRowId?: string;
	selectedRowIdSet: ReadonlySet<string>;
	selectedRows: ObjectRow[];
	tableSort?: ObjectTableSortState;
	visibleRows: ObjectRow[];
}

interface BrowserViewModelOptions {
	activeTab?: BrowseTabState;
	connections: ConnectionMetadata[];
	navigationRowId?: string;
	page: ObjectPageState;
}

interface BrowserViewSelectionState {
	selectedRowIdSet: ReadonlySet<string>;
	selectedRows: ObjectRow[];
}

interface BrowserViewRowsState extends BrowserViewSelectionState {
	activeRowElementId?: string;
	navigationRowId?: string;
	tableSort?: ObjectTableSortState;
	visibleRows: ObjectRow[];
}

export function useBrowserViewModel(): BrowserViewModel {
	const activeTab = useRendererActiveTab();
	const draftValue = useFilterDraftValue(activeTab?.id);
	const connections = useRendererConnections();
	const navigationRowId = useNavigationRowId();
	const page = useObjectPageState();

	const activeTabWithDraft = useMemo(
		() => (activeTab && draftValue !== undefined ? { ...activeTab, filterText: draftValue } : activeTab),
		[activeTab, draftValue],
	);
	const selection = useMemo(() => browserViewSelectionStateForTab(activeTab, page.rows), [activeTab, page.rows]);
	const rowState = useMemo(
		() => browserViewRowsStateForTab(activeTabWithDraft, navigationRowId, page.rows, selection),
		[activeTabWithDraft, navigationRowId, page.rows, selection],
	);
	const model = useMemo(
		() => buildBrowserViewModel({ activeTab: activeTabWithDraft, connections, page }, rowState),
		[activeTabWithDraft, connections, page, rowState],
	);

	useLayoutEffect(() => {
		if (navigationRowId !== undefined) {
			return;
		}
		const restoredSelectionRow = model.visibleRows.find((row) => model.selectedRowIdSet.has(row.id));
		if (restoredSelectionRow) {
			setNavigationRowId(restoredSelectionRow.id);
		}
	}, [model.selectedRowIdSet, model.visibleRows, navigationRowId]);

	return model;
}

// The selection actions need the same rows the table shows, but they need them
// when the user acts rather than when a component renders. Subscribing through
// `useBrowserViewModel` for that would re-render the caller on every listing,
// filter, focus and connection change; this reads the same bounded derivation
// using current store inputs. The draft filter wins over the persisted one
// exactly as it does above, so acting on a pending filter edit selects what is
// on screen rather than what was last saved.
export function getVisibleObjectRows(): ObjectRow[] {
	const activeTab = getRendererActiveTab();
	const rows = getObjectPage().rows;
	if (!activeTab) {
		return visibleObjectTableRows(rows);
	}
	return visibleObjectTableRows(rows, {
		filterText: getFilterDraftValue(activeTab.id) ?? activeTab.filterText,
		sort: activeTab.sort,
	});
}

export function buildBrowserViewModel(
	{ activeTab, connections, navigationRowId, page }: BrowserViewModelOptions,
	rowState: BrowserViewRowsState = browserViewRowsStateForTab(activeTab, navigationRowId, page.rows),
): BrowserViewModel {
	const activeConnection = connections.find((connection) => connection.id === activeTab?.connectionId);

	return {
		activeConnection,
		activeRowElementId: rowState.activeRowElementId,
		browserStatusLocation: browserStatusLocationForTab(activeConnection, activeTab),
		canRefreshEmptyState: canRefreshBrowserEmptyState(activeTab, page),
		emptyState: browserEmptyStateModel(activeTab, page, rowState.visibleRows.length),
		emptyRefreshLabel: page.status === REFRESH_TO_LOAD_STATUS ? "Refresh to load" : "Retry refresh",
		navigationRowId: rowState.navigationRowId,
		selectedRowIdSet: rowState.selectedRowIdSet,
		selectedRows: rowState.selectedRows,
		tableSort: rowState.tableSort,
		visibleRows: rowState.visibleRows,
	};
}

function browserViewSelectionStateForTab(
	activeTab: BrowseTabState | undefined,
	rows: ObjectRow[],
): BrowserViewSelectionState {
	const selectedRows = selectedRowsForTab(activeTab, rows);
	return { selectedRows, selectedRowIdSet: new Set(selectedRows.map((row) => row.id)) };
}

function browserViewRowsStateForTab(
	activeTab: BrowseTabState | undefined,
	navigationRowId: string | undefined,
	rows: ObjectRow[],
	selection: BrowserViewSelectionState = browserViewSelectionStateForTab(activeTab, rows),
): BrowserViewRowsState {
	const tableState = activeTab ? { filterText: activeTab.filterText, sort: activeTab.sort } : undefined;
	const visibleRows = visibleObjectTableRows(rows, tableState);
	const resolvedNavigationRowId = activeTab
		? objectSelectionNavigationRowId({
				focusedRowId: navigationRowId,
				visibleRows,
			})
		: undefined;

	return {
		activeRowElementId: resolvedNavigationRowId ? objectRowElementId(resolvedNavigationRowId) : undefined,
		navigationRowId: resolvedNavigationRowId,
		...selection,
		tableSort: objectTableSortStateForView(tableState),
		visibleRows,
	};
}

function browserStatusLocationForTab(
	activeConnection: ConnectionMetadata | undefined,
	activeTab?: Pick<BrowseTabState, "bucket">,
): string | undefined {
	if (!activeConnection) {
		return undefined;
	}
	const region = activeTab?.bucket
		? (activeConnection.bucketRegions[activeTab.bucket] ?? activeConnection.region)
		: activeConnection.region;
	return `${activeConnection.displayName}${region ? ` · ${region}` : ""}`;
}

function browserEmptyStateModel(
	activeTab: Pick<BrowseTabState, "bucket" | "connectionId" | "filterText"> | undefined,
	page: Pick<ObjectPageState, "directJumpFeedback" | "directJumpPreviousStatus" | "loading" | "rows" | "status">,
	visibleRowCount: number,
): BrowserEmptyStateModel {
	const status = isResolvingFieldDirectJumpObjectPage(page)
		? (page.directJumpPreviousStatus ?? page.status)
		: page.status;
	if (!activeTab?.connectionId) {
		return {
			description: "Select a connection in the sidebar to browse its buckets and objects.",
			kind: "unbound",
			title: status,
		};
	}

	if (!activeTab.bucket) {
		return {
			description: "Choose a bucket from Navigation to browse its objects.",
			kind: "prefix",
		};
	}

	const hasActiveFilter = Boolean(activeTab?.filterText.trim());
	if (hasActiveFilter && page.rows.length > 0 && visibleRowCount === 0) {
		return {
			description: "Try another filter or clear it.",
			kind: "filtered",
			title: "No matches in loaded rows",
		};
	}

	return { description: status, kind: "prefix" };
}

function canRefreshBrowserEmptyState(
	activeTab: BrowseTabState | undefined,
	page: Pick<ObjectPageState, "loading" | "rows" | "status">,
): boolean {
	return (
		Boolean(activeTab?.connectionId && activeTab.bucket) &&
		(!page.loading || page.status === REFRESHING_OBJECTS_STATUS) &&
		page.rows.length === 0 &&
		page.status !== END_OF_PREFIX_STATUS
	);
}
