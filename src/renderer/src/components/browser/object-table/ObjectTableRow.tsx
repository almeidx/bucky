import type { Row } from "@tanstack/react-table";
import type { ObjectTableFeatures } from "./objectTableColumnMetadata.js";
import type { MouseEvent, ReactElement } from "react";
import { TableRow } from "#components/ui/table";
import type { ObjectRow } from "../../../../../shared/types.js";
import { SelectionContextMenuTrigger } from "../../menus/SelectionContextMenuTrigger.js";
import { ObjectTableRowCells } from "./ObjectTableRowCells.js";
import { buildObjectTableRowPresentationModel } from "./objectTableRowPresentationModel.js";
export { objectRowElementId } from "./objectTableRowPresentationModel.js";
export { VirtualPaddingRow } from "./ObjectTableVirtualPaddingRow.js";

interface ObjectTableRowProps {
  activeCellElementId?: string;
  activeRowElementId?: string;
  index: number;
  rowModel: Row<ObjectTableFeatures, ObjectRow>;
  selected: boolean;
  virtualized: boolean;
  measureElement(element: HTMLTableRowElement | null): void;
  onOpenRow(row: ObjectRow): void;
  onRowAuxClick(row: ObjectRow, event: MouseEvent<HTMLTableRowElement>): void;
  onRowContextMenu(row: ObjectRow, index: number, event: MouseEvent<HTMLTableRowElement>): void;
  onRowSelect(row: ObjectRow, index: number, event: MouseEvent<HTMLTableRowElement>): void;
}

export function ObjectTableRow({
  activeCellElementId,
  activeRowElementId,
  index,
  rowModel,
  selected,
  virtualized,
  measureElement,
  onOpenRow,
  onRowAuxClick,
  onRowContextMenu,
  onRowSelect,
}: ObjectTableRowProps): ReactElement {
  const row = rowModel.original;
  const model = buildObjectTableRowPresentationModel(row, index);
  return (
    <SelectionContextMenuTrigger
      triggerId={row.id}
      trigger={
        <TableRow
          aria-rowindex={model.ariaRowIndex}
          aria-selected={selected}
          data-active-row={activeRowElementId === model.elementId ? "true" : undefined}
          data-state={selected ? "selected" : undefined}
          data-index={index}
          data-object-row=""
          id={model.elementId}
          ref={(element) => {
            if (virtualized) {
              measureElement(element);
            }
          }}
          onClick={(event) => onRowSelect(row, index, event)}
          onAuxClick={(event) => onRowAuxClick(row, event)}
          onContextMenu={(event) => onRowContextMenu(row, index, event)}
          onDoubleClick={() => onOpenRow(row)}
        >
          <ObjectTableRowCells
            activeCellElementId={activeCellElementId}
            rowModel={rowModel}
            rowPresentation={model}
          />
        </TableRow>
      }
    />
  );
}
