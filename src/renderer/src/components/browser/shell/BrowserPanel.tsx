import {
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type RefObject,
  useEffect,
  useRef,
} from "react";
import type { ObjectRow } from "../../../../../shared/types.js";
import { isResolvingFieldDirectJumpObjectPage } from "../../../app/direct-jump/directJumpState.js";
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
  focusedTableRef: RefObject<HTMLDivElement | null>;
  navigationRowId?: string;
  rows: ObjectRow[];
  selectedRowCount: number;
  selectedRowIds: ReadonlySet<string>;
  statusLocation?: string;
  tableSort?: ObjectTableSortState;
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

export function BrowserPanel({
  activeRowElementId,
  canRefreshEmptyState,
  emptyState,
  emptyRefreshLabel,
  focusedTableRef,
  navigationRowId,
  rows,
  selectedRowCount,
  selectedRowIds,
  statusLocation,
  tableSort,
  onCancelPageList,
  onKeyDown,
  onOpenRow,
  onRefresh,
  onRetryNextPage,
  onRowAuxClick,
  onRowContextMenu,
  onRowSelect,
  onScroll,
  onWorkspaceContextMenu,
  onSort,
}: BrowserPanelProps): ReactElement {
  const page = useObjectPageState();
  const resolvingDirectJump = isResolvingFieldDirectJumpObjectPage(page);
  const restoreTableFocusRef = useRef(false);

  useEffect(() => {
    if (page.loading || !restoreTableFocusRef.current) {
      return;
    }
    restoreTableFocusRef.current = false;
    if (page.rows.length > 0) {
      focusedTableRef.current?.querySelector<HTMLElement>('[role="grid"]')?.focus();
    }
  }, [focusedTableRef, page.loading, page.rows.length]);

  function refreshEmptyState(): void {
    restoreTableFocusRef.current = true;
    onRefresh();
  }

  function restoreTableFocus(): void {
    focusedTableRef.current
      ?.querySelector<HTMLElement>("[role='grid']")
      ?.focus({ preventScroll: true });
  }

  return (
    <section className="browser-panel" data-object-shortcut-scope>
      <ObjectTable
        activeRowElementId={activeRowElementId}
        canRefreshEmptyState={canRefreshEmptyState}
        emptyState={emptyState}
        emptyRefreshLabel={emptyRefreshLabel}
        focusedTableRef={focusedTableRef}
        loading={page.loading && !resolvingDirectJump}
        navigationRowId={navigationRowId}
        rows={rows}
        selectedRowIds={selectedRowIds}
        sort={tableSort}
        onKeyDown={onKeyDown}
        onOpenRow={onOpenRow}
        onRefresh={refreshEmptyState}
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
        onCancelPageList={onCancelPageList}
        onRestoreTableFocus={restoreTableFocus}
        onRetryNextPage={onRetryNextPage}
      />
    </section>
  );
}
