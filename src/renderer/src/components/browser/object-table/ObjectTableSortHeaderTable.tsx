import type { Column, HeaderGroup } from "@tanstack/react-table";
import type { ObjectTableFeatures } from "./objectTableColumnMetadata.js";
import type { ReactElement } from "react";
import type { ObjectRow } from "../../../../../shared/types.js";
import { ObjectTableColGroup } from "./ObjectTableColGroup.js";
import { ObjectTableHeader } from "./ObjectTableHeader.js";
import { ObjectTableResponsiveSortMenu } from "./ObjectTableResponsiveSortMenu.js";
import type { ObjectTableSortColumn, ObjectTableSortState } from "./objectTableTypes.js";
import { useObjectTableSortLayout } from "./useObjectTableSortLayout.js";

interface ObjectTableSortHeaderTableProps {
  headerGroups: HeaderGroup<ObjectTableFeatures, ObjectRow>[];
  leafColumns: Column<ObjectTableFeatures, ObjectRow>[];
  sort?: ObjectTableSortState;
  onSort(column: ObjectTableSortColumn): Promise<void>;
}

export function ObjectTableSortHeaderTable({
  headerGroups,
  leafColumns,
  sort,
  onSort,
}: ObjectTableSortHeaderTableProps): ReactElement {
  const layout = useObjectTableSortLayout(sort?.column);

  return (
    <div className="sticky top-0 z-1 bg-background" ref={layout.surfaceRef}>
      {layout.compact ? (
        <ObjectTableResponsiveSortMenu
          controlOwnerId={layout.controlOwnerId}
          open={layout.menuOpen}
          sort={sort}
          onOpenChange={layout.setMenuOpen}
          onSort={onSort}
        />
      ) : (
        <table
          className="w-full table-fixed bg-background text-xs"
          data-object-table-sort-header=""
          role="presentation"
        >
          <ObjectTableColGroup leafColumns={leafColumns} />
          <ObjectTableHeader
            controlOwnerId={layout.controlOwnerId}
            headerGroups={headerGroups}
            sort={sort}
            onSort={onSort}
          />
        </table>
      )}
    </div>
  );
}
