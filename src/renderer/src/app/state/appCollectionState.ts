import type { BrowseTabState, ObjectRow } from "../../../../shared/types.js";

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

export function selectedRowsForTab(tab: BrowseTabState | undefined, rows: ObjectRow[]): ObjectRow[] {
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

export function isObjectKeyDeletedByRequest(
	key: string,
	keys: ReadonlySet<string>,
	prefixes: readonly string[],
): boolean {
	return keys.has(key) || prefixes.some((prefix) => key.startsWith(prefix));
}

export interface ObjectRowKeysAndPrefixes {
	keys: string[];
	prefixes: string[];
}

/** Splits rows into what a delete or download request addresses; undefined when there is nothing to address. */
export function objectRowKeysAndPrefixes(rows: readonly ObjectRow[]): ObjectRowKeysAndPrefixes | undefined {
	const keys = rows.filter((row) => row.type !== "prefix").map((row) => row.key);
	const prefixes = rows.filter((row) => row.type === "prefix").map((row) => row.key);
	return keys.length > 0 || prefixes.length > 0 ? { keys, prefixes } : undefined;
}
