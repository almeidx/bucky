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

// Deliberate shadcn boundary: TanStack Virtual must own this native table's scroll and
// measurement element. Wrapping it in Table/ScrollArea changes that contract; controls,
// feedback, and row status inside the grid still use stock shadcn primitives.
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
  onRowAuxClick,
  onRowContextMenu,
  onRowSelect,
  onScroll,
  onSort,
}: ObjectTableGridProps): ReactElement {
  const columnCount = leafColumns.length;
  const selectRowAndFocus: ObjectTableGridTableProps["onRowSelect"] = (row, index, event) => {
    focusedTableRef.current?.focus({ preventScroll: true });
    onRowSelect(row, index, event);
  };

  return (
    <div
      aria-activedescendant={activeRowElementId}
      aria-colcount={columnCount}
      aria-label="Object list"
      aria-rowcount={rowCount + 1}
      className="object-table"
      ref={focusedTableRef}
      onKeyDown={(event) => {
        if (event.target === event.currentTarget) {
          onKeyDown(event);
        }
      }}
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
        onRowAuxClick={onRowAuxClick}
        onRowContextMenu={onRowContextMenu}
        onRowSelect={selectRowAndFocus}
        onSort={onSort}
      />
      {emptyState}
    </div>
  );
}
