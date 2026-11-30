import type { KeyboardEvent, MouseEvent } from "react";
import type { ObjectRow } from "../../../../../shared/types.js";
import { cancelPageListRequest, prefetchNextPage } from "../../../app/prefixes/prefixListing.js";
import { openRow } from "../navigation/browserNavigation.js";
import type { ObjectTableSortColumn } from "../object-table/objectTableTypes.js";
import { requestSort } from "../object-table/objectTableViewStateActions.js";
import { handleTableKeyDown, openRowContextMenu, selectRow } from "../selection/objectSelection.js";
import { openFolderRowFromAuxClick, openWorkspaceContextMenu, refreshActivePrefix } from "./browserPanelActions.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface BrowserPanelActions {
	onCancelPageList: () => void;
	onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
	onOpenRow: (row: ObjectRow) => void;
	onRefresh: () => void;
	onRetryNextPage: () => void;
	onRowAuxClick: (row: ObjectRow, event: MouseEvent<HTMLTableRowElement>) => void;
	onRowContextMenu: (row: ObjectRow, index: number, event: MouseEvent<HTMLTableRowElement>) => void;
	onRowSelect: (row: ObjectRow, index: number, event: MouseEvent<HTMLTableRowElement>) => void;
	onScroll: () => void;
	onWorkspaceContextMenu: (event: MouseEvent<HTMLDivElement>) => void;
	onSort: (column: ObjectTableSortColumn) => Promise<void>;
}

// TRANSITIONAL(untangle): remove with app/controller
// Nothing renders these any more: the panel, table and status bar import the functions themselves, and the
// table owns its prefetch-on-scroll hook (ObjectTableGrid). `onTableScroll` is only passed through for app/browser.
export function useBrowserPanelActions({ onTableScroll }: { onTableScroll: () => void }): BrowserPanelActions {
	return {
		onCancelPageList: cancelPageListRequest,
		onKeyDown: (event) => void handleTableKeyDown(event),
		onOpenRow: (row) => void openRow(row),
		onRefresh: refreshActivePrefix,
		onRetryNextPage: () => void prefetchNextPage(),
		onRowAuxClick: openFolderRowFromAuxClick,
		onRowContextMenu: (row, _index, event) => void openRowContextMenu(row, event),
		onRowSelect: (row, index, event) => void selectRow(row, index, event),
		onScroll: onTableScroll,
		onWorkspaceContextMenu: openWorkspaceContextMenu,
		onSort: requestSort,
	};
}
