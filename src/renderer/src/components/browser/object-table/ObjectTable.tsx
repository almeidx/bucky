import {
  type Column,
  type ColumnDef,
  type HeaderGroup,
  type Row,
  useTable,
} from "@tanstack/react-table";
import {
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type RefObject,
  useMemo,
} from "react";
import { formatBytes } from "../../../../../shared/modelFormatting.js";
import type { ObjectRow } from "../../../../../shared/types.js";
import { formatRowTypeForDisplay, formatTimestamp } from "../../../formatters.js";
import type { BrowserEmptyStateModel } from "../shell/browserViewEmptyState.js";
import { ObjectTableEmptyState } from "./ObjectTableEmptyState.js";
import { ObjectTableGrid } from "./ObjectTableGrid.js";
import {
  createObjectTableColumnMeta,
  OBJECT_TABLE_FEATURES,
  type ObjectTableFeatures,
} from "./objectTableColumnMetadata.js";
import {
  OBJECT_TABLE_SORT_COLUMNS,
  OBJECT_TABLE_SORT_LABELS,
  type ObjectTableSortColumn,
  type ObjectTableSortState,
} from "./objectTableTypes.js";
import {
  type ObjectTableFocusedVirtualizerModel,
  useObjectTableVirtualizer,
} from "./useObjectTableVirtualizer.js";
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
      busy={loading}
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
      loading={loading}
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

interface ObjectTableRenderModelOptions {
  focusedRowId?: string;
  focusedTableRef: RefObject<HTMLDivElement | null>;
  rows: ObjectRow[];
}

export interface ObjectTableRenderModel extends ObjectTableModel {
  virtualizer: ObjectTableFocusedVirtualizerModel;
}

export function useObjectTableRenderModel({
  focusedRowId,
  focusedTableRef,
  rows,
}: ObjectTableRenderModelOptions): ObjectTableRenderModel {
  const tableModel = useObjectTableModel({ rows });
  const activeRowIndex = useMemo(
    () => (focusedRowId ? indexOfTableRow(tableModel.tableRows, focusedRowId) : undefined),
    [tableModel.tableRows, focusedRowId],
  );
  const virtualizer = useObjectTableVirtualizer({
    activeRowIndex,
    focusedTableRef,
    tableRows: tableModel.tableRows,
  });

  return {
    ...tableModel,
    virtualizer,
  };
}

function indexOfTableRow(tableRows: ObjectTableModel["tableRows"], focusedRowId: string): number {
  return tableRows.findIndex((tableRow) => tableRow.original.id === focusedRowId);
}

interface ObjectTableModelOptions {
  rows: ObjectRow[];
}

export interface ObjectTableModel {
  headerGroups: HeaderGroup<ObjectTableFeatures, ObjectRow>[];
  leafColumns: Column<ObjectTableFeatures, ObjectRow>[];
  tableRows: Row<ObjectTableFeatures, ObjectRow>[];
}

export function useObjectTableModel({ rows }: ObjectTableModelOptions): ObjectTableModel {
  const table = useTable({
    columns: OBJECT_TABLE_COLUMNS,
    data: rows,
    features: OBJECT_TABLE_FEATURES,
    getRowId: (row) => row.id,
  });

  // Columns are never hidden, so the core all-columns accessors match the
  // v8 visible-columns behavior without registering columnVisibilityFeature.
  return {
    headerGroups: table.getHeaderGroups(),
    leafColumns: table.getAllLeafColumns(),
    tableRows: table.getRowModel().rows,
  };
}

export const OBJECT_TABLE_COLUMNS: ColumnDef<ObjectTableFeatures, ObjectRow>[] =
  OBJECT_TABLE_SORT_COLUMNS.map((column, index) => ({
    id: column,
    accessorFn: (row) => objectTableColumnAccessorValue(row, column),
    cell: ({ row }) => objectTableColumnDisplayValue(row.original, column),
    header: OBJECT_TABLE_SORT_LABELS[column],
    meta: {
      objectTable: createObjectTableColumnMeta(column, index),
    },
  }));

export function objectTableColumnDisplayValue(
  row: ObjectRow,
  column: ObjectTableSortColumn,
): string {
  if (column === "name") {
    return row.displayName;
  }
  if (column === "type") {
    return formatRowTypeForDisplay(row);
  }
  if (column === "size") {
    return formatBytes(row.size);
  }
  return formatTimestamp(row.lastModified);
}

export function objectTableColumnAccessorValue(
  row: ObjectRow,
  column: ObjectTableSortColumn,
): number | string | undefined {
  if (column === "name") {
    return row.displayName;
  }
  if (column === "type") {
    return formatRowTypeForDisplay(row);
  }
  return row[column];
}
