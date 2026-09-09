import type { ObjectRow, RowType, SortColumn, SortDirection } from "./types.js";

const nameCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export function sortRows(
  rows: ObjectRow[],
  column: SortColumn,
  direction: SortDirection,
): ObjectRow[] {
  const sorted = rows.toSorted((left, right) => {
    const group = rowTypeRank(left.type) - rowTypeRank(right.type);
    if (group !== 0) {
      return group;
    }
    const multiplier = direction === "asc" ? 1 : -1;
    return compareByColumn(left, right, column) * multiplier;
  });
  return sorted;
}

export function filterRows(rows: ObjectRow[], filterText: string): ObjectRow[] {
  const terms = filterText.trim().toLowerCase().split(/\s+/u).filter(Boolean);
  if (terms.length === 0) {
    return rows;
  }
  return rows.filter((row) => {
    const haystack = `${row.displayName}\n${row.key}\n${row.contentType ?? ""}`.toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}

function rowTypeRank(type: RowType): number {
  if (type === "prefix") {
    return 0;
  }
  if (type === "folder-marker") {
    return 1;
  }
  return 2;
}

function compareByColumn(left: ObjectRow, right: ObjectRow, column: SortColumn): number {
  if (column === "type") {
    return rowTypeRank(left.type) - rowTypeRank(right.type);
  }
  if (column === "size") {
    return (left.size ?? -1) - (right.size ?? -1);
  }
  if (column === "lastModified") {
    return Date.parse(left.lastModified ?? "0") - Date.parse(right.lastModified ?? "0");
  }
  if (column === "storageClass") {
    return (left.storageClass ?? "").localeCompare(right.storageClass ?? "");
  }
  return nameCollator.compare(left.displayName, right.displayName);
}
