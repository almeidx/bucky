import { formatBytes, formatCount } from "./modelFormatting.js";
import type {
	ConfirmationLevel,
	DeletePlan,
	DeletePreviewItem,
	DeleteVersioningStatus,
	LoadAllEstimate,
	ObjectRow,
} from "./types.js";

export function estimateLoadAll(loadedCount: number, isTruncated: boolean): LoadAllEstimate {
	const estimatedObjects = isTruncated ? Math.max(loadedCount * 4, loadedCount + 1000) : loadedCount;
	const estimatedListRequests = Math.max(1, Math.ceil(estimatedObjects / 1000));
	const estimatedMemoryBytes = estimatedObjects * 320;
	return {
		estimatedObjects,
		estimatedListRequests,
		estimatedMemoryBytes,
		message: `About ${formatCount(estimatedObjects)} objects, ${formatCount(estimatedListRequests)} LIST requests, and ${formatBytes(
			estimatedMemoryBytes,
		)} RAM may be needed.`,
	};
}

export function deleteConfirmationPlan(input: {
	keys: string[];
	prefixes: string[];
	bucket: string;
	rows?: readonly Pick<ObjectRow, "key" | "type">[];
	versioningStatus?: DeleteVersioningStatus;
}): DeletePlan {
	const recursive = input.prefixes.length > 0;
	const count = input.keys.length + input.prefixes.length;
	let level: ConfirmationLevel = "plain";
	if (recursive) {
		level = "typed";
	} else if (count > 5) {
		level = "count";
	}
	const preview = deletePreviewItems(input).slice(0, 5);
	const versioningStatus = input.versioningStatus ?? "unversioned";
	const versioningWarning = deleteVersioningWarning(versioningStatus);
	const typedValue = recursive ? (input.prefixes.length === 1 ? input.prefixes[0] : input.bucket) : undefined;
	return {
		level,
		typedValue,
		objectCount: input.keys.length,
		prefixCount: input.prefixes.length,
		preview,
		remainingCount: Math.max(0, count - preview.length),
		versioningStatus,
		versioningWarning,
		message:
			level === "typed" ? "Review the captured recursive delete request." : "Review the captured delete request.",
	};
}

function deletePreviewItems(input: {
	keys: string[];
	prefixes: string[];
	rows?: readonly Pick<ObjectRow, "key" | "type">[];
}): DeletePreviewItem[] {
	if (input.rows) {
		return input.rows.map((row) => ({
			key: row.key,
			type: row.type === "prefix" ? "Prefix" : row.type === "folder-marker" ? "Folder marker" : "Object",
		}));
	}
	return [
		...input.keys.map((key) => ({ key, type: "Object" as const })),
		...input.prefixes.map((key) => ({ key, type: "Prefix" as const })),
	];
}

function deleteVersioningWarning(status: DeleteVersioningStatus): string | undefined {
	if (status === "versioned") {
		return "This bucket appears versioned. Delete creates a delete marker and does not purge previous versions.";
	}
	if (status === "unknown") {
		return "Bucket versioning could not be checked. Delete may create delete markers and will not purge prior versions.";
	}
	return undefined;
}

/** Suspended versioning still keeps the versions already written, so it counts as versioned. */
export function isBucketVersioningVisible(status?: string): boolean {
	const normalized = status?.trim().toLowerCase();
	return normalized === "enabled" || normalized === "suspended";
}
