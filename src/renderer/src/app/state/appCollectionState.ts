import type { BrowseTabState, BucketSummary, ObjectRow } from "../../../../shared/types.js";

export function mergeRows(existing: ObjectRow[], incoming: ObjectRow[]): ObjectRow[] {
  const byId = new Map(existing.map((row) => [row.id, row]));
  for (const row of incoming) {
    byId.set(row.id, row);
  }
  return [...byId.values()];
}

export function selectedRowIdsForTab(tab: BrowseTabState, rows: ObjectRow[]): string[] {
  const selectedRowIds = tab.selectedRowIds ?? [];
  if (selectedRowIds.length > 0) {
    return selectedRowIds;
  }
  const selectedKeys = new Set(tab.selectedKeys);
  return rows.filter((row) => selectedKeys.has(row.key)).map((row) => row.id);
}

export function selectedRowsForTab(
  tab: BrowseTabState | undefined,
  rows: ObjectRow[],
): ObjectRow[] {
  if (!tab) {
    return [];
  }
  const selectedRowIdSet = new Set(selectedRowIdsForTab(tab, rows));
  return rows.filter((row) => selectedRowIdSet.has(row.id));
}

export function objectRowsForIds(rows: ObjectRow[], rowIds: string[]): ObjectRow[] {
  const rowsById = new Map(rows.map((row) => [row.id, row]));
  return rowIds.flatMap((id) => {
    const row = rowsById.get(id);
    return row ? [row] : [];
  });
}

export function uniqueStrings(values: string[]): string[] {
  return [...new Set(values)];
}

export function upsertVisibleBucket(
  buckets: BucketSummary[],
  name: string,
  status: BucketSummary["status"] = "unverified",
): BucketSummary[] {
  if (buckets.some((bucket) => bucket.name === name)) {
    return buckets;
  }
  return [...buckets, { name, status, manuallyPinned: true }];
}

export function isPreviewableObjectRow(row: ObjectRow | undefined): row is ObjectRow {
  return Boolean(row && row.type !== "prefix");
}

export function isRowDeletedByRequest(
  row: ObjectRow,
  keys: ReadonlySet<string>,
  prefixes: readonly string[],
): boolean {
  return (
    prefixes.some((prefix) => row.key.startsWith(prefix)) ||
    (row.type !== "prefix" && keys.has(row.key))
  );
}

export function isObjectKeyDeletedByRequest(
  key: string,
  keys: ReadonlySet<string>,
  prefixes: readonly string[],
): boolean {
  return keys.has(key) || prefixes.some((prefix) => key.startsWith(prefix));
}
