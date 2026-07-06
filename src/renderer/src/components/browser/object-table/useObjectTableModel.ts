import {
  getCoreRowModel,
  useReactTable,
  type Column,
  type HeaderGroup,
  type Row,
} from "@tanstack/react-table";
import type { ObjectRow } from "../../../../../shared/types.js";
import { OBJECT_TABLE_COLUMNS } from "./objectTableColumns.js";

interface ObjectTableModelOptions {
  rows: ObjectRow[];
}

export interface ObjectTableModel {
  headerGroups: HeaderGroup<ObjectRow>[];
  leafColumns: Column<ObjectRow>[];
  tableRows: Row<ObjectRow>[];
}

export function useObjectTableModel({ rows }: ObjectTableModelOptions): ObjectTableModel {
  const table = useReactTable({
    columns: OBJECT_TABLE_COLUMNS,
    data: rows,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.id,
  });

  return {
    headerGroups: table.getHeaderGroups(),
    leafColumns: table.getVisibleLeafColumns(),
    tableRows: table.getRowModel().rows,
  };
}
