import type { Row } from "@tanstack/react-table";
import type { MouseEvent, ReactElement } from "react";
import type { ObjectRow } from "../../../../../shared/types.js";
import { ObjectTableRowCells } from "./ObjectTableRowCells.js";
import { buildObjectTableRowPresentationModel } from "./objectTableRowPresentationModel.js";
export { objectRowElementId } from "./objectTableRowPresentationModel.js";
export { VirtualPaddingRow } from "./ObjectTableVirtualPaddingRow.js";

interface ObjectTableRowProps {
  index: number;
  rowModel: Row<ObjectRow>;
  selected: boolean;
  virtualized: boolean;
  measureElement(element: HTMLTableRowElement | null): void;
  onOpenRow(row: ObjectRow): void;
  onRowAuxClick(row: ObjectRow, event: MouseEvent<HTMLTableRowElement>): void;
  onRowContextMenu(row: ObjectRow, index: number, event: MouseEvent<HTMLTableRowElement>): void;
  onRowSelect(row: ObjectRow, index: number, event: MouseEvent<HTMLTableRowElement>): void;
}

export function ObjectTableRow({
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
  const model = buildObjectTableRowPresentationModel(row, index, selected);
  return (
    <tr
      aria-rowindex={model.ariaRowIndex}
      aria-selected={selected}
      className={model.className}
      data-index={index}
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
      <ObjectTableRowCells rowModel={rowModel} rowPresentation={model} />
    </tr>
  );
}
