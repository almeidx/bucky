import type { ColumnDef } from "@tanstack/react-table";
import type { ObjectRow } from "../../../../../shared/types.js";
import {
  createObjectTableColumnMeta,
  type ObjectTableFeatures,
} from "./objectTableColumnMetadata.js";
import {
  objectTableColumnAccessorValue,
  objectTableColumnDisplayValue,
} from "./objectTableColumnValues.js";
import { OBJECT_TABLE_SORT_COLUMNS, OBJECT_TABLE_SORT_LABELS } from "./objectTableTypes.js";

export { objectTableColumnDisplayValue } from "./objectTableColumnValues.js";

export const OBJECT_TABLE_COLUMNS: ColumnDef<ObjectTableFeatures, ObjectRow>[] =
  OBJECT_TABLE_SORT_COLUMNS.map((column, index) => ({
    id: column,
    accessorFn: (row) => objectTableColumnAccessorValue(row, column),
    cell: ({ row }) => objectTableColumnDisplayValue(row.original, column),
    header: OBJECT_TABLE_SORT_LABELS[column],
    meta: {
      objectTable: createObjectTableColumnMeta(column, index),
    },
  }));
