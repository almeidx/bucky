import type { Row } from "@tanstack/react-table";
import type { ObjectTableFeatures } from "./objectTableColumnMetadata.js";
import type { MouseEvent, ReactElement } from "react";
import { TableBody } from "#components/ui/table";
import type { ObjectRow } from "../../../../../shared/types.js";
import { ObjectTableRow } from "./ObjectTableRow.js";
import type { ObjectTableVirtualRow } from "./objectTableTypes.js";

export interface ObjectTableBodyProps {
  activeCellElementId?: string;
  activeRowElementId?: string;
  bottomPadding: number;
  columnCount: number;
  selectedRowIds: ReadonlySet<string>;
  tableRows: Row<ObjectTableFeatures, ObjectRow>[];
  topPadding: number;
  virtualized: boolean;
  virtualRowsToRender: readonly ObjectTableVirtualRow[];
  measureElement(element: HTMLTableRowElement | null): void;
  onOpenRow(row: ObjectRow): void;
  onRowAuxClick(row: ObjectRow, event: MouseEvent<HTMLTableRowElement>): void;
  onRowContextMenu(row: ObjectRow, index: number, event: MouseEvent<HTMLTableRowElement>): void;
  onRowSelect(row: ObjectRow, index: number, event: MouseEvent<HTMLTableRowElement>): void;
}

export function ObjectTableBody({
  activeCellElementId,
  activeRowElementId,
  bottomPadding,
  columnCount,
  selectedRowIds,
  tableRows,
  topPadding,
  virtualized,
  virtualRowsToRender,
  measureElement,
  onOpenRow,
  onRowAuxClick,
  onRowContextMenu,
  onRowSelect,
}: ObjectTableBodyProps): ReactElement {
  return (
    <TableBody>
      {topPadding > 0 && <VirtualPaddingRow colSpan={columnCount} height={topPadding} />}
      {virtualRowsToRender.map((virtualRow) => {
        const rowModel = tableRows[virtualRow.index];
        if (!rowModel) {
          return null;
        }
        const row = rowModel.original;
        return (
          <ObjectTableRow
            activeCellElementId={activeCellElementId}
            activeRowElementId={activeRowElementId}
            index={virtualRow.index}
            key={row.id}
            measureElement={measureElement}
            rowModel={rowModel}
            selected={selectedRowIds.has(row.id)}
            virtualized={virtualized}
            onOpenRow={onOpenRow}
            onRowAuxClick={onRowAuxClick}
            onRowContextMenu={onRowContextMenu}
            onRowSelect={onRowSelect}
          />
        );
      })}
      {bottomPadding > 0 && <VirtualPaddingRow colSpan={columnCount} height={bottomPadding} />}
    </TableBody>
  );
}

interface VirtualPaddingRowProps {
  colSpan: number;
  height: number;
}

function VirtualPaddingRow({ colSpan, height }: VirtualPaddingRowProps): ReactElement {
  return (
    <tr aria-hidden="true" className="virtual-padding-row">
      <td aria-label="Virtual scroll spacer" colSpan={colSpan} style={{ height }} />
    </tr>
  );
}
