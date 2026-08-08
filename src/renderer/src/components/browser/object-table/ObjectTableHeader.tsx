import { flexRender, type Header, type HeaderGroup } from "@tanstack/react-table";
import { type ReactElement, useId } from "react";
import { Button } from "#components/ui/button";
import { TableHead, TableHeader, TableRow } from "#components/ui/table";
import type { ObjectRow } from "../../../../../shared/types.js";
import { objectTableColumnMeta, type ObjectTableFeatures } from "./objectTableColumnMetadata.js";
import { buildObjectTableSortHeaderModel } from "./objectTableSortHeaderModel.js";
import type { ObjectTableSortColumn, ObjectTableSortState } from "./objectTableTypes.js";

interface ObjectTableHeaderProps {
  controlOwnerId: string;
  headerGroups: HeaderGroup<ObjectTableFeatures, ObjectRow>[];
  sort?: ObjectTableSortState;
  onSort(column: ObjectTableSortColumn): Promise<void>;
}

export function ObjectTableHeader({
  controlOwnerId,
  headerGroups,
  sort,
  onSort,
}: ObjectTableHeaderProps): ReactElement {
  return (
    <TableHeader className="bg-background" role="presentation">
      {headerGroups.map((headerGroup) => (
        <TableRow key={headerGroup.id} role="presentation">
          {headerGroup.headers.map((header) => (
            <SortHeader
              controlOwnerId={controlOwnerId}
              header={header}
              key={header.id}
              sort={sort}
              onSort={onSort}
            />
          ))}
        </TableRow>
      ))}
    </TableHeader>
  );
}

function SortHeader({
  controlOwnerId,
  header,
  sort,
  onSort,
}: {
  controlOwnerId: string;
  header: Header<ObjectTableFeatures, ObjectRow, unknown>;
  sort?: ObjectTableSortState;
  onSort(column: ObjectTableSortColumn): Promise<void>;
}): ReactElement {
  const columnMeta = objectTableColumnMeta(header.column);
  const descriptionId = useId();
  const model = buildObjectTableSortHeaderModel(
    columnMeta.sortColumn,
    columnMeta.ariaColIndex,
    sort,
    columnMeta.label,
  );
  const SortIcon = model.icon;
  return (
    <TableHead className={columnMeta.colClassName} role="presentation">
      <Button
        aria-describedby={descriptionId}
        aria-label={model.ariaLabel}
        className="w-full justify-start"
        data-object-table-sort-column={model.column}
        data-object-table-sort-control="wide"
        data-object-table-sort-owner={controlOwnerId}
        onClick={() => void onSort(model.column)}
        size="sm"
        type="button"
        variant={model.buttonVariant}
      >
        <span>{flexRender(header.column.columnDef.header, header.getContext())}</span>
        <SortIcon aria-hidden="true" data-icon="inline-end" />
      </Button>
      <span className="sr-only" id={descriptionId}>
        {model.description}
      </span>
    </TableHead>
  );
}
