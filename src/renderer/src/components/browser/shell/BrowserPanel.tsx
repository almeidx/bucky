import type { KeyboardEvent, MouseEvent, ReactElement, RefObject } from "react";
import type { ObjectRow } from "../../../../../shared/types.js";
import { useObjectPageState } from "../../../state/objectPageStore.js";
import type { BrowserEmptyStateModel } from "./browserViewEmptyState.js";
import { BrowserStatusBar } from "./BrowserStatusBar.js";
import {
  ObjectTable,
  type ObjectTableSortColumn,
  type ObjectTableSortState,
} from "../object-table/ObjectTable.js";

interface BrowserPanelProps {
  activeRowElementId?: string;
  canRefreshEmptyState: boolean;
  emptyState: BrowserEmptyStateModel;
  emptyRefreshLabel: string;
  focusedRowId?: string;
  focusedTableRef: RefObject<HTMLDivElement | null>;
  rows: ObjectRow[];
  selectedRowCount: number;
  selectedRowIds: ReadonlySet<string>;
  statusLocation?: string;
  tableSort?: ObjectTableSortState;
  onCancelLoadAll(): void;
  onCancelPageList(): void;
  onKeyDown(event: KeyboardEvent<HTMLElement>): void;
  onOpenRow(row: ObjectRow): void;
  onRefresh(): void;
  onRowAuxClick(row: ObjectRow, event: MouseEvent<HTMLTableRowElement>): void;
  onRowContextMenu(row: ObjectRow, index: number, event: MouseEvent<HTMLTableRowElement>): void;
  onRowSelect(row: ObjectRow, index: number, event: MouseEvent<HTMLTableRowElement>): void;
  onScroll(): void;
  onWorkspaceContextMenu(event: MouseEvent<HTMLDivElement>): void;
  onSort(column: ObjectTableSortColumn): Promise<void>;
}

export function BrowserPanel({
  activeRowElementId,
  canRefreshEmptyState,
  emptyState,
  emptyRefreshLabel,
  focusedRowId,
  focusedTableRef,
  rows,
  selectedRowCount,
  selectedRowIds,
  statusLocation,
  tableSort,
  onCancelLoadAll,
  onCancelPageList,
  onKeyDown,
  onOpenRow,
  onRefresh,
  onRowAuxClick,
  onRowContextMenu,
  onRowSelect,
  onScroll,
  onWorkspaceContextMenu,
  onSort,
}: BrowserPanelProps): ReactElement {
  const page = useObjectPageState();

  return (
    <section aria-busy={page.loading} className="browser-panel" data-object-shortcut-scope>
      <ObjectTable
        activeRowElementId={activeRowElementId}
        canRefreshEmptyState={canRefreshEmptyState}
        emptyState={emptyState}
        emptyRefreshLabel={emptyRefreshLabel}
        focusedRowId={focusedRowId}
        focusedTableRef={focusedTableRef}
        loading={page.loading}
        rows={rows}
        selectedRowIds={selectedRowIds}
        sort={tableSort}
        onKeyDown={onKeyDown}
        onOpenRow={onOpenRow}
        onRefresh={onRefresh}
        onRowAuxClick={onRowAuxClick}
        onRowContextMenu={onRowContextMenu}
        onRowSelect={onRowSelect}
        onScroll={onScroll}
        onWorkspaceContextMenu={onWorkspaceContextMenu}
        onSort={onSort}
      />
      <BrowserStatusBar
        page={page}
        selectedRowCount={selectedRowCount}
        statusLocation={statusLocation}
        onCancelLoadAll={onCancelLoadAll}
        onCancelPageList={onCancelPageList}
      />
    </section>
  );
}
