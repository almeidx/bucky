import type { KeyboardEvent, MouseEvent } from "react";
import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
import { dialogSourceFromTab } from "../../../state/dialogSourceFactories.js";
import type { WorkspaceContextMenuState } from "../../../state/contextMenuStore.js";
import type { LoadAllActions } from "../../../app/load-all/useLoadAllActions.js";
import type { ObjectSelectionController } from "../selection/objectSelectionController.js";
import type { ObjectTableSortColumn } from "../object-table/ObjectTable.js";
import type { ObjectTableViewStateActions } from "../object-table/objectTableViewStateActions.js";
import type { PrefixPageListActions } from "../../../app/prefixes/prefixPageListTypes.js";
import type { BrowserNavigationActions } from "../navigation/useBrowserNavigationActions.js";

interface BrowserPanelActionsOptions {
  cancelLoadAllRows: LoadAllActions["cancelLoadAllRows"];
  cancelPageListRequest: PrefixPageListActions["cancelPageListRequest"];
  latestActiveTab(): BrowseTabState | undefined;
  objectSelection: Pick<
    ObjectSelectionController,
    "handleTableKeyDown" | "openRowContextMenu" | "selectRow"
  >;
  onTableScroll(): void;
  openFolderInNewTab: BrowserNavigationActions["openFolderInNewTab"];
  openRow: BrowserNavigationActions["openRow"];
  prefetchNextPage: PrefixPageListActions["prefetchNextPage"];
  refreshPrefix: PrefixPageListActions["refreshPrefix"];
  requestSort: ObjectTableViewStateActions["requestSort"];
  showWorkspaceContextMenu(menu: WorkspaceContextMenuState): void;
}

export interface BrowserPanelActions {
  onCancelLoadAll(): void;
  onCancelPageList(): void;
  onKeyDown(event: KeyboardEvent<HTMLElement>): void;
  onOpenRow(row: ObjectRow): void;
  onRefresh(): void;
  onRetryNextPage(): void;
  onRowAuxClick(row: ObjectRow, event: MouseEvent<HTMLTableRowElement>): void;
  onRowContextMenu(row: ObjectRow, index: number, event: MouseEvent<HTMLTableRowElement>): void;
  onRowSelect(row: ObjectRow, index: number, event: MouseEvent<HTMLTableRowElement>): void;
  onScroll(): void;
  onWorkspaceContextMenu(event: MouseEvent<HTMLDivElement>): void;
  onSort(column: ObjectTableSortColumn): Promise<void>;
}

export function useBrowserPanelActions({
  cancelLoadAllRows,
  cancelPageListRequest,
  latestActiveTab,
  objectSelection,
  onTableScroll,
  openFolderInNewTab,
  openRow,
  prefetchNextPage,
  refreshPrefix,
  requestSort,
  showWorkspaceContextMenu,
}: BrowserPanelActionsOptions): BrowserPanelActions {
  return {
    onCancelLoadAll: cancelLoadAllRows,
    onCancelPageList: cancelPageListRequest,
    onKeyDown: (event) => void objectSelection.handleTableKeyDown(event),
    onOpenRow: (row) => void openRow(row),
    onRefresh: () => {
      const activeTab = latestActiveTab();
      if (activeTab) {
        void refreshPrefix(activeTab);
      }
    },
    onRetryNextPage: () => void prefetchNextPage(),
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
    onWorkspaceContextMenu: (event) => {
      if (!isBlankWorkspaceContextMenuTarget(event.target, event.currentTarget)) {
        return;
      }
      const source = dialogSourceFromTab(latestActiveTab());
      if (!source) {
        return;
      }
      event.preventDefault();
      const keyboardInvoked = event.clientX === 0 && event.clientY === 0;
      showWorkspaceContextMenu({
        x: keyboardInvoked ? 24 : event.clientX,
        y: keyboardInvoked ? 24 : event.clientY,
        source,
      });
    },
    onSort: requestSort,
  };
}

export function isBlankWorkspaceContextMenuTarget(
  target: EventTarget | null,
  workspace?: HTMLElement,
): boolean {
  if (!(target instanceof Element)) {
    return false;
  }
  if (workspace && !workspace.contains(target)) {
    return false;
  }
  return !target.closest(
    '[data-object-row], thead, button, a, input, select, textarea, [role="button"]',
  );
}
