import { flexRender, type Header, type HeaderGroup } from "@tanstack/react-table";
import { ChevronDown } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import type { ObjectRow } from "../../../../../shared/types.js";
import { objectTableColumnMeta } from "./objectTableColumnMetadata.js";
import { buildObjectTableSortHeaderModel } from "./objectTableSortHeaderModel.js";
import type { ObjectTableSortColumn, ObjectTableSortState } from "./objectTableTypes.js";

interface ObjectTableHeaderProps {
  headerGroups: HeaderGroup<ObjectRow>[];
  sort?: ObjectTableSortState;
  onSort(column: ObjectTableSortColumn): Promise<void>;
}

export function ObjectTableHeader({
  headerGroups,
  sort,
  onSort,
}: ObjectTableHeaderProps): ReactElement {
  return (
    <thead>
      {headerGroups.map((headerGroup) => (
        <tr aria-rowindex={1} key={headerGroup.id}>
          {headerGroup.headers.map((header) => (
            <SortHeader header={header} key={header.id} sort={sort} onSort={onSort} />
          ))}
        </tr>
      ))}
    </thead>
  );
}

function SortHeader({
  header,
  sort,
  onSort,
}: {
  header: Header<ObjectRow, unknown>;
  sort?: ObjectTableSortState;
  onSort(column: ObjectTableSortColumn): Promise<void>;
}): ReactElement {
  const columnMeta = objectTableColumnMeta(header.column);
  const model = buildObjectTableSortHeaderModel(
    columnMeta.sortColumn,
    columnMeta.ariaColIndex,
    sort,
    columnMeta.label,
  );
  return (
    <th aria-colindex={model.columnIndex} aria-sort={model.ariaSort} scope="col">
      <Button
        aria-label={model.ariaLabel}
        className="w-full justify-start"
        onClick={() => void onSort(model.column)}
        size="sm"
        type="button"
        variant={model.buttonVariant}
      >
        <span>{flexRender(header.column.columnDef.header, header.getContext())}</span>
        <ChevronDown aria-hidden="true" className={model.iconClassName} data-icon="inline-end" />
      </Button>
    </th>
  );
}
