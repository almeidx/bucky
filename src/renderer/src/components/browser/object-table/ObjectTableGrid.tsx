import { type KeyboardEvent, type ReactElement, type ReactNode, type RefObject } from "react";
import { ObjectTableGridTable, type ObjectTableGridTableProps } from "./ObjectTableGridTable.js";

interface ObjectTableGridProps extends Omit<ObjectTableGridTableProps, "columnCount"> {
  activeRowElementId?: string;
  emptyState?: ReactNode;
  focusedTableRef: RefObject<HTMLDivElement | null>;
  rowCount: number;
  onKeyDown(event: KeyboardEvent<HTMLDivElement>): void;
  onScroll(): void;
}

export function ObjectTableGrid({
  activeRowElementId,
  emptyState,
  focusedTableRef,
  headerGroups,
  leafColumns,
  rowCount,
  selectedRowIds,
  sort,
  tableRows,
  virtualizer,
  onKeyDown,
  onOpenRow,
  onRowContextMenu,
  onRowSelect,
  onScroll,
  onSort,
}: ObjectTableGridProps): ReactElement {
  const columnCount = leafColumns.length;

  return (
    <div
      aria-activedescendant={activeRowElementId}
      aria-colcount={columnCount}
      aria-label="Object list"
      aria-rowcount={rowCount + 1}
      className="object-table"
      ref={focusedTableRef}
      onKeyDown={onKeyDown}
      onScroll={onScroll}
      role="grid"
      tabIndex={0}
    >
      <ObjectTableGridTable
        columnCount={columnCount}
        headerGroups={headerGroups}
        leafColumns={leafColumns}
        selectedRowIds={selectedRowIds}
        sort={sort}
        tableRows={tableRows}
        virtualizer={virtualizer}
        onOpenRow={onOpenRow}
        onRowContextMenu={onRowContextMenu}
        onRowSelect={onRowSelect}
        onSort={onSort}
      />
      {emptyState}
    </div>
  );
}
