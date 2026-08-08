import { useTable, type Column, type HeaderGroup, type Row } from "@tanstack/react-table";
import type { ObjectRow } from "../../../../../shared/types.js";
import { OBJECT_TABLE_FEATURES, type ObjectTableFeatures } from "./objectTableColumnMetadata.js";
import { OBJECT_TABLE_COLUMNS } from "./objectTableColumns.js";

interface ObjectTableModelOptions {
  rows: ObjectRow[];
}

export interface ObjectTableModel {
  headerGroups: HeaderGroup<ObjectTableFeatures, ObjectRow>[];
  leafColumns: Column<ObjectTableFeatures, ObjectRow>[];
  tableRows: Row<ObjectTableFeatures, ObjectRow>[];
}

export function useObjectTableModel({ rows }: ObjectTableModelOptions): ObjectTableModel {
  const table = useTable({
    columns: OBJECT_TABLE_COLUMNS,
    data: rows,
    features: OBJECT_TABLE_FEATURES,
    getRowId: (row) => row.id,
  });

  // Columns are never hidden, so the core all-columns accessors match the
  // v8 visible-columns behavior without registering columnVisibilityFeature.
  return {
    headerGroups: table.getHeaderGroups(),
    leafColumns: table.getAllLeafColumns(),
    tableRows: table.getRowModel().rows,
  };
}
