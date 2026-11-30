import { escapeKeyForDisplay } from "./modelTextEscaping.js";
import type { HeadObjectDetails, ObjectRow, RowType, SortColumn, SortDirection } from "./types.js";

export function makeObjectRow(input: {
	key: string;
	prefix: string;
	type: RowType;
	size?: number;
	lastModified?: string;
	etag?: string;
	storageClass?: string;
	contentType?: string;
}): ObjectRow {
	return {
		id: `${input.type}:${input.key}`,
		type: input.type,
		key: input.key,
		displayName: displayNameForKey(input.key, input.prefix, input.type),
		size: input.size,
		lastModified: input.lastModified,
		etag: input.etag,
		storageClass: input.storageClass,
		contentType: input.contentType,
	};
}

function displayNameForKey(key: string, prefix: string, type: RowType): string {
	const normalized = key.startsWith(prefix) ? key.slice(prefix.length) : key;
	let displayName: string;
	if (type === "prefix") {
		displayName = normalized.endsWith("/") ? normalized.slice(0, -1) || "/" : normalized || "/";
	} else if (type === "folder-marker") {
		const withoutTrailing = normalized.endsWith("/") ? normalized.slice(0, -1) : normalized;
		displayName = withoutTrailing || "/";
	} else {
		const parts = normalized.split("/");
		displayName = parts.at(-1) || normalized || key;
	}
	return escapeKeyForDisplay(displayName);
}

export function objectDetailsToInspector(input: {
	bucket: string;
	key: string;
	size?: number;
	lastModified?: string;
	etag?: string;
	checksum?: Record<string, string>;
	storageClass?: string;
	contentType?: string;
	contentDisposition?: string;
	contentEncoding?: string;
	cacheControl?: string;
	metadata?: Record<string, string>;
	tags?: Record<string, string>;
	versioningWarning?: string;
	detectedRegion?: string;
}): HeadObjectDetails {
	return {
		bucket: input.bucket,
		key: input.key,
		escapedKey: escapeKeyForDisplay(input.key),
		s3Uri: `s3://${input.bucket}/${input.key}`,
		size: input.size,
		lastModified: input.lastModified,
		etag: input.etag,
		checksum: input.checksum,
		storageClass: input.storageClass,
		contentType: input.contentType,
		contentDisposition: input.contentDisposition,
		contentEncoding: input.contentEncoding,
		cacheControl: input.cacheControl,
		metadata: input.metadata ?? {},
		tags: input.tags,
		versioningWarning: input.versioningWarning,
		detectedRegion: input.detectedRegion,
	};
}

const nameCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** Prefixes sort before folder markers, and both before objects, whatever the column and direction. */
export function sortRows(rows: ObjectRow[], column: SortColumn, direction: SortDirection): ObjectRow[] {
	const multiplier = direction === "asc" ? 1 : -1;
	return rows.toSorted(
		(left, right) =>
			rowTypeRank(left.type) - rowTypeRank(right.type) || compareByColumn(left, right, column) * multiplier,
	);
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
	return type === "folder-marker" ? 1 : 2;
}

/** Compares two rows of the same type: sortRows has already grouped them. */
function compareByColumn(left: ObjectRow, right: ObjectRow, column: SortColumn): number {
	if (column === "size") {
		return (left.size ?? -1) - (right.size ?? -1);
	}
	if (column === "lastModified") {
		return Date.parse(left.lastModified ?? "0") - Date.parse(right.lastModified ?? "0");
	}
	if (column === "storageClass") {
		return (left.storageClass ?? "").localeCompare(right.storageClass ?? "");
	}
	if (column === "type") {
		return 0;
	}
	return nameCollator.compare(left.displayName, right.displayName);
}
