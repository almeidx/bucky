/* oxlint-disable jsx-a11y/prefer-tag-over-role -- A data-cell in an interactive ARIA grid is explicitly a gridcell. */
import { flexRender, type Row } from "@tanstack/react-table";
import { File, Folder, FolderOpen } from "lucide-react";
import type { ReactElement } from "react";
import { Badge } from "#components/ui/badge";
import { TableCell, TableHead } from "#components/ui/table";
import type { ObjectRow } from "../../../../../shared/types.js";
import { objectTableColumnMeta, type ObjectTableFeatures } from "./objectTableColumnMetadata.js";
import type {
  ObjectTableRowIconKind,
  ObjectTableRowPresentationModel,
} from "./objectTableRowPresentationModel.js";
import { objectTableCellElementId } from "./objectTableRowPresentationModel.js";

interface ObjectTableRowCellsProps {
  activeCellElementId?: string;
  rowModel: Row<ObjectTableFeatures, ObjectRow>;
  rowPresentation: ObjectTableRowPresentationModel;
}

export function ObjectTableRowCells({
  activeCellElementId,
  rowModel,
  rowPresentation,
}: ObjectTableRowCellsProps): ReactElement {
  return (
    <>
      {rowModel.getAllCells().map((cell) => {
        const columnMeta = objectTableColumnMeta(cell.column);
        const cellElementId = objectTableCellElementId(
          rowPresentation.elementId,
          columnMeta.ariaColIndex,
        );
        const renderedCell = flexRender(cell.column.columnDef.cell, cell.getContext());
        if (columnMeta.cellRole === "rowheader") {
          return (
            <TableHead
              aria-colindex={columnMeta.ariaColIndex}
              className={columnMeta.colClassName}
              data-active-cell={activeCellElementId === cellElementId ? "true" : undefined}
              id={cellElementId}
              key={cell.id}
              scope="row"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <ObjectTableRowIcon kind={rowPresentation.iconKind} />
                <span className="min-w-0 truncate">{renderedCell}</span>
                {rowPresentation.status && (
                  <Badge className="max-w-60 min-w-0" variant={rowPresentation.status.variant}>
                    <span className="min-w-0 truncate">{rowPresentation.status.label}</span>
                  </Badge>
                )}
              </div>
            </TableHead>
          );
        }
        return (
          <TableCell
            aria-colindex={columnMeta.ariaColIndex}
            className={columnMeta.colClassName}
            data-active-cell={activeCellElementId === cellElementId ? "true" : undefined}
            id={cellElementId}
            key={cell.id}
            role="gridcell"
          >
            {renderedCell}
          </TableCell>
        );
      })}
    </>
  );
}

function ObjectTableRowIcon({ kind }: { kind: ObjectTableRowIconKind }): ReactElement {
  switch (kind) {
    case "file":
      return <File data-icon="inline-start" />;
    case "folder":
      return <Folder data-icon="inline-start" />;
    case "folder-open":
      return <FolderOpen data-icon="inline-start" />;
  }
}
