import type { Column, HeaderGroup, Row } from "@tanstack/react-table";
import type { MouseEvent, ReactElement } from "react";
import type { ObjectRow } from "../../../../../shared/types.js";
import { ObjectTableBody } from "./ObjectTableBody.js";
import { ObjectTableColGroup } from "./ObjectTableColGroup.js";
import { ObjectTableHeader } from "./ObjectTableHeader.js";
import type { ObjectTableSortColumn, ObjectTableSortState } from "./objectTableTypes.js";
import type { ObjectTableVirtualizerModel } from "./useObjectTableVirtualizer.js";

export interface ObjectTableGridTableProps {
  columnCount: number;
  headerGroups: HeaderGroup<ObjectRow>[];
  leafColumns: Column<ObjectRow>[];
  selectedRowIds: ReadonlySet<string>;
  sort?: ObjectTableSortState;
  tableRows: Row<ObjectRow>[];
  virtualizer: ObjectTableVirtualizerModel;
  onOpenRow(row: ObjectRow): void;
  onRowAuxClick(row: ObjectRow, event: MouseEvent<HTMLTableRowElement>): void;
  onRowContextMenu(row: ObjectRow, index: number, event: MouseEvent<HTMLTableRowElement>): void;
  onRowSelect(row: ObjectRow, index: number, event: MouseEvent<HTMLTableRowElement>): void;
  onSort(column: ObjectTableSortColumn): Promise<void>;
}

export function ObjectTableGridTable({
  columnCount,
  headerGroups,
  leafColumns,
  selectedRowIds,
  sort,
  tableRows,
  virtualizer,
  onOpenRow,
  onRowAuxClick,
  onRowContextMenu,
  onRowSelect,
  onSort,
}: ObjectTableGridTableProps): ReactElement {
  return (
    <table className="w-full table-fixed text-xs">
      <ObjectTableColGroup leafColumns={leafColumns} />
      <ObjectTableHeader headerGroups={headerGroups} sort={sort} onSort={onSort} />
      <ObjectTableBody
        bottomPadding={virtualizer.bottomPadding}
        columnCount={columnCount}
        measureElement={virtualizer.measureElement}
        selectedRowIds={selectedRowIds}
        tableRows={tableRows}
        topPadding={virtualizer.topPadding}
        virtualized={virtualizer.virtualized}
        virtualRowsToRender={virtualizer.virtualRowsToRender}
        onOpenRow={onOpenRow}
        onRowAuxClick={onRowAuxClick}
        onRowContextMenu={onRowContextMenu}
        onRowSelect={onRowSelect}
      />
    </table>
  );
}
