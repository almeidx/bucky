import { formatBytes } from "../../../../../shared/model.js";
import type { ObjectRow } from "../../../../../shared/types.js";
import { formatRowTypeForDisplay, formatTimestamp } from "../../../formatters.js";
import type { ObjectTableSortColumn } from "./objectTableTypes.js";

export function objectTableColumnDisplayValue(
  row: ObjectRow,
  column: ObjectTableSortColumn,
): string {
  if (column === "name") {
    return row.displayName;
  }
  if (column === "type") {
    return formatRowTypeForDisplay(row);
  }
  if (column === "size") {
    return formatBytes(row.size);
  }
  return formatTimestamp(row.lastModified);
}

export function objectTableColumnAccessorValue(
  row: ObjectRow,
  column: ObjectTableSortColumn,
): number | string | undefined {
  if (column === "name") {
    return row.displayName;
  }
  if (column === "type") {
    return formatRowTypeForDisplay(row);
  }
  return row[column];
}
