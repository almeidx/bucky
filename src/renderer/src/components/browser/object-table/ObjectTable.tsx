import { type KeyboardEvent, type MouseEvent, type ReactElement, type RefObject } from "react";
import type { ObjectRow } from "../../../../../shared/types.js";
import type { BrowserEmptyStateModel } from "../shell/browserViewEmptyState.js";
import { ObjectTableEmptyState } from "./ObjectTableEmptyState.js";
import { ObjectTableGrid } from "./ObjectTableGrid.js";
import type { ObjectTableSortColumn, ObjectTableSortState } from "./objectTableTypes.js";
import { useObjectTableRenderModel } from "./useObjectTableRenderModel.js";

export {
  OBJECT_TABLE_SORT_COLUMNS,
  OBJECT_TABLE_SORT_COLUMN_SET,
  type ObjectTableSortColumn,
  type ObjectTableSortPatch,
  type ObjectTableSortState,
} from "./objectTableTypes.js";
export { objectRowElementId } from "./ObjectTableRow.js";

export interface ObjectTableProps {
  activeRowElementId?: string;
  canRefreshEmptyState: boolean;
  emptyState: BrowserEmptyStateModel;
  emptyRefreshLabel: string;
  focusedRowId?: string;
  focusedTableRef: RefObject<HTMLDivElement | null>;
  loading: boolean;
  rows: ObjectRow[];
  selectedRowIds: ReadonlySet<string>;
  sort?: ObjectTableSortState;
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

export function ObjectTable({
  activeRowElementId,
  canRefreshEmptyState,
  emptyState,
  emptyRefreshLabel,
  focusedRowId,
  focusedTableRef,
  loading,
  rows,
  selectedRowIds,
  sort,
  onKeyDown,
  onOpenRow,
  onRefresh,
  onRowAuxClick,
  onRowContextMenu,
  onRowSelect,
  onScroll,
  onWorkspaceContextMenu,
  onSort,
}: ObjectTableProps): ReactElement {
  const { headerGroups, leafColumns, tableRows, virtualizer } = useObjectTableRenderModel({
    focusedRowId,
    focusedTableRef,
    rows,
  });

  return (
    <ObjectTableGrid
      activeRowElementId={activeRowElementId}
      activeRowRendered={virtualizer.activeRowRendered}
      emptyState={
        rows.length === 0 ? (
          <ObjectTableEmptyState
            canRefreshEmptyState={canRefreshEmptyState}
            emptyState={emptyState}
            emptyRefreshLabel={emptyRefreshLabel}
            loading={loading}
            onRefresh={onRefresh}
          />
        ) : undefined
      }
      focusedTableRef={focusedTableRef}
      headerGroups={headerGroups}
      leafColumns={leafColumns}
      selectedRowIds={selectedRowIds}
      sort={sort}
      tableRows={tableRows}
      virtualizer={virtualizer}
      onKeyDown={onKeyDown}
      onOpenRow={onOpenRow}
      onRowAuxClick={onRowAuxClick}
      onRowContextMenu={onRowContextMenu}
      onRowSelect={onRowSelect}
      onScroll={onScroll}
      onWorkspaceContextMenu={onWorkspaceContextMenu}
      onSort={onSort}
    />
  );
}
