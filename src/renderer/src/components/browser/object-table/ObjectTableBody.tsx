import type { Row } from "@tanstack/react-table";
import type { MouseEvent, ReactElement } from "react";
import type { ObjectRow } from "../../../../../shared/types.js";
import { ObjectTableRow } from "./ObjectTableRow.js";
import { VirtualPaddingRow } from "./ObjectTableVirtualPaddingRow.js";
import type { ObjectTableVirtualRow } from "./objectTableTypes.js";

export interface ObjectTableBodyProps {
  bottomPadding: number;
  columnCount: number;
  selectedRowIds: ReadonlySet<string>;
  tableRows: Row<ObjectRow>[];
  topPadding: number;
  virtualized: boolean;
  virtualRowsToRender: readonly ObjectTableVirtualRow[];
  measureElement(element: HTMLTableRowElement | null): void;
  onOpenRow(row: ObjectRow): void;
  onRowContextMenu(row: ObjectRow, index: number, event: MouseEvent<HTMLTableRowElement>): void;
  onRowSelect(row: ObjectRow, index: number, event: MouseEvent<HTMLTableRowElement>): void;
}

export function ObjectTableBody({
  bottomPadding,
  columnCount,
  selectedRowIds,
  tableRows,
  topPadding,
  virtualized,
  virtualRowsToRender,
  measureElement,
  onOpenRow,
  onRowContextMenu,
  onRowSelect,
}: ObjectTableBodyProps): ReactElement {
  return (
    <tbody>
      {topPadding > 0 && <VirtualPaddingRow colSpan={columnCount} height={topPadding} />}
      {virtualRowsToRender.map((virtualRow) => {
        const rowModel = tableRows[virtualRow.index];
        if (!rowModel) {
          return null;
        }
        const row = rowModel.original;
        return (
          <ObjectTableRow
            index={virtualRow.index}
            key={row.id}
            measureElement={measureElement}
            rowModel={rowModel}
            selected={selectedRowIds.has(row.id)}
            virtualized={virtualized}
            onOpenRow={onOpenRow}
            onRowContextMenu={onRowContextMenu}
            onRowSelect={onRowSelect}
          />
        );
      })}
      {bottomPadding > 0 && <VirtualPaddingRow colSpan={columnCount} height={bottomPadding} />}
    </tbody>
  );
}
