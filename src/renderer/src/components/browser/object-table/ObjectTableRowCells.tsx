import { flexRender, type Row } from "@tanstack/react-table";
import { File, Folder, FolderOpen } from "lucide-react";
import type { ReactElement } from "react";
import { Badge } from "#components/ui/badge";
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
            <th aria-colindex={columnMeta.ariaColIndex} key={cell.id} scope="row">
              <ObjectTableRowIcon kind={rowPresentation.iconKind} />
              <span className="row-name">{renderedCell}</span>
              {rowPresentation.status && (
                <Badge className="row-status" variant={rowPresentation.status.variant}>
                  <span className="min-w-0 truncate">{rowPresentation.status.label}</span>
                </Badge>
              )}
            </th>
          );
        }
        return (
          <td aria-colindex={columnMeta.ariaColIndex} key={cell.id}>
            {renderedCell}
          </td>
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
