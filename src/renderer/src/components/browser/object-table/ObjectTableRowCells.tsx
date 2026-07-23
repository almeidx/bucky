import { flexRender, type Row } from "@tanstack/react-table";
import { File, Folder, FolderOpen } from "lucide-react";
import type { ReactElement } from "react";
import { Badge } from "#components/ui/badge";
import { TableCell, TableHead } from "#components/ui/table";
import type { ObjectRow } from "../../../../../shared/types.js";
import { objectTableColumnMeta } from "./objectTableColumnMetadata.js";
import type {
  ObjectTableRowIconKind,
  ObjectTableRowPresentationModel,
} from "./objectTableRowPresentationModel.js";

interface ObjectTableRowCellsProps {
  rowModel: Row<ObjectRow>;
  rowPresentation: ObjectTableRowPresentationModel;
}

export function ObjectTableRowCells({
  rowModel,
  rowPresentation,
}: ObjectTableRowCellsProps): ReactElement {
  return (
    <>
      {rowModel.getVisibleCells().map((cell) => {
        const columnMeta = objectTableColumnMeta(cell.column);
        const renderedCell = flexRender(cell.column.columnDef.cell, cell.getContext());
        if (columnMeta.cellRole === "rowheader") {
          return (
            <TableHead aria-colindex={columnMeta.ariaColIndex} key={cell.id} scope="row">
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
          <TableCell aria-colindex={columnMeta.ariaColIndex} key={cell.id}>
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
