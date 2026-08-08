import { flexRender, type HeaderGroup } from "@tanstack/react-table";
import type { ReactElement } from "react";
import { TableHead, TableHeader, TableRow } from "#components/ui/table";
import type { ObjectRow } from "../../../../../shared/types.js";
import { cn } from "../../../lib/utils.js";
import { objectTableColumnMeta, type ObjectTableFeatures } from "./objectTableColumnMetadata.js";
import { buildObjectTableSortHeaderModel } from "./objectTableSortHeaderModel.js";
import type { ObjectTableSortState } from "./objectTableTypes.js";

interface ObjectTableSemanticHeaderProps {
  headerGroups: HeaderGroup<ObjectTableFeatures, ObjectRow>[];
  sort?: ObjectTableSortState;
}

export function ObjectTableSemanticHeader({
  headerGroups,
  sort,
}: ObjectTableSemanticHeaderProps): ReactElement {
  return (
    <TableHeader className="[&_tr]:border-0">
      {headerGroups.map((headerGroup) => (
        <TableRow aria-rowindex={1} className="h-0 border-0" key={headerGroup.id}>
          {headerGroup.headers.map((header) => {
            const columnMeta = objectTableColumnMeta(header.column);
            const model = buildObjectTableSortHeaderModel(
              columnMeta.sortColumn,
              columnMeta.ariaColIndex,
              sort,
              columnMeta.label,
            );
            return (
              <TableHead
                aria-colindex={model.columnIndex}
                aria-sort={model.ariaSort}
                className={cn(columnMeta.colClassName, "h-0 border-0 p-0")}
                key={header.id}
                scope="col"
              >
                <span className="sr-only">
                  {flexRender(header.column.columnDef.header, header.getContext())}
                </span>
              </TableHead>
            );
          })}
        </TableRow>
      ))}
    </TableHeader>
  );
}
