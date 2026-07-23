import type { KeyboardEvent, MouseEvent } from "react";
import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
import type { LoadAllActions } from "../../../app/load-all/useLoadAllActions.js";
import type { ObjectSelectionController } from "../selection/useObjectSelectionController.js";
import type { ObjectTableSortColumn } from "../object-table/ObjectTable.js";
import type { ObjectTableViewStateActions } from "../object-table/useObjectTableViewStateActions.js";
import type { PrefixPageListActions } from "../../../app/prefixes/prefixPageListTypes.js";
import type { BrowserNavigationActions } from "../navigation/useBrowserNavigationActions.js";

interface BrowserPanelActionsOptions {
  activeTab?: BrowseTabState;
  cancelLoadAllRows: LoadAllActions["cancelLoadAllRows"];
  cancelPageListRequest: PrefixPageListActions["cancelPageListRequest"];
  objectSelection: Pick<
    ObjectSelectionController,
    "handleTableKeyDown" | "openRowContextMenu" | "selectRow"
  >;
  onTableScroll(): void;
  openFolderInNewTab: BrowserNavigationActions["openFolderInNewTab"];
  openRow: BrowserNavigationActions["openRow"];
  refreshPrefix: PrefixPageListActions["refreshPrefix"];
  requestSort: ObjectTableViewStateActions["requestSort"];
}

export interface BrowserPanelActions {
  onCancelLoadAll(): void;
  onCancelPageList(): void;
  onKeyDown(event: KeyboardEvent<HTMLDivElement>): void;
  onOpenRow(row: ObjectRow): void;
  onRefresh(): void;
  onRowAuxClick(row: ObjectRow, event: MouseEvent<HTMLTableRowElement>): void;
  onRowContextMenu(row: ObjectRow, index: number, event: MouseEvent<HTMLTableRowElement>): void;
  onRowSelect(row: ObjectRow, index: number, event: MouseEvent<HTMLTableRowElement>): void;
  onScroll(): void;
  onSort(column: ObjectTableSortColumn): Promise<void>;
}

export function useBrowserPanelActions({
  activeTab,
  cancelLoadAllRows,
  cancelPageListRequest,
  objectSelection,
  onTableScroll,
  openFolderInNewTab,
  openRow,
  refreshPrefix,
  requestSort,
}: BrowserPanelActionsOptions): BrowserPanelActions {
  return {
    onCancelLoadAll: cancelLoadAllRows,
    onCancelPageList: cancelPageListRequest,
    onKeyDown: (event) => void objectSelection.handleTableKeyDown(event),
    onOpenRow: (row) => void openRow(row),
    onRefresh: () => {
      if (activeTab) {
        void refreshPrefix(activeTab);
      }
    },
    onRowAuxClick: (row, event) => {
      if (row.type !== "prefix" || event.button !== 1) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      void openFolderInNewTab(row);
    },
    onRowContextMenu: (row, index, event) =>
      void objectSelection.openRowContextMenu(row, index, event),
    onRowSelect: (row, index, event) => void objectSelection.selectRow(row, index, event),
    onScroll: onTableScroll,
    onSort: requestSort,
  };
}
