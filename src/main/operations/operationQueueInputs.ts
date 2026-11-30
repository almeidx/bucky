import { isRecord } from "../../shared/guards.js";
import { normalizeUserMetadataKey } from "../../shared/modelMetadata.js";
import { assertRenamePlanSafety } from "../../shared/modelRenamePlan.js";
import type {
	ConflictPolicy,
	ConnectionId,
	DownloadPathLayout,
	DownloadRequest,
	MetadataRewriteInput,
	RemoteConflictPolicy,
	RenamePlan,
	RenamePlanItem,
	RenamePrefixPlanItem,
	UploadRequest,
} from "../../shared/types.js";
import {
	normalizeNonEmptyString,
	normalizeOptionalTrimmedString,
	normalizeRequiredBoolean,
	normalizeRequiredString,
	normalizeStringValue,
} from "../normalization.js";

export function normalizeDownloadInput(input: unknown): DownloadRequest {
	if (!isRecord(input)) {
		throw new Error("Download input must be an object.");
	}
	const request: DownloadRequest = {
		connectionId: normalizeRequiredString(input.connectionId, "Connection id") as ConnectionId,
		bucket: normalizeRequiredString(input.bucket, "Bucket"),
		keys: normalizeObjectKeyArray(input.keys, "Download keys"),
		prefixes: normalizePrefixArray(input.prefixes, "Download prefixes"),
		conflictPolicy: normalizeConflictPolicy(input.conflictPolicy),
	};
	const destination = normalizeOptionalDownloadDestination(input.destination);
	if (destination) {
		request.destination = destination;
	}
	const destinationKind = normalizeDownloadDestinationKind(input.destinationKind);
	if (destinationKind) {
		request.destinationKind = destinationKind;
	}
	const pathLayout = normalizeDownloadPathLayout(input.pathLayout);
	if (pathLayout) {
		request.pathLayout = pathLayout;
	}
	if (request.keys.length === 0 && request.prefixes.length === 0) {
		throw new Error("Download request must include at least one key or prefix.");
	}
	return request;
}

export function normalizeUploadInput(input: unknown): UploadRequest {
	if (!isRecord(input)) {
		throw new Error("Upload input must be an object.");
	}
	const request: UploadRequest = {
		connectionId: normalizeRequiredString(input.connectionId, "Connection id") as ConnectionId,
		bucket: normalizeRequiredString(input.bucket, "Bucket"),
		prefix: normalizeUploadPrefix(input.prefix),
		paths: normalizeUploadPathArray(input.paths),
		conflictPolicy: normalizeRemoteConflictPolicy(input.conflictPolicy),
	};
	if (request.paths.length === 0) {
		throw new Error("Upload request must include at least one local path.");
	}
	return request;
}

function normalizeOptionalDownloadDestination(value: unknown): string | undefined {
	if (value === undefined) {
		return undefined;
	}
	if (typeof value !== "string") {
		throw new Error("Download destination must be a string.");
	}
	return value.trim() ? value : undefined;
}

function normalizeUploadPrefix(value: unknown): string {
	if (value === undefined) {
		return "";
	}
	if (typeof value !== "string") {
		throw new Error("Upload prefix must be a string.");
	}
	return value.replace(/^\/+/u, "");
}

function normalizeUploadPathArray(value: unknown): string[] {
	if (!Array.isArray(value)) {
		throw new Error("Upload paths must be an array.");
	}
	return value.map((item) => {
		if (typeof item !== "string") {
			throw new Error("Upload paths must contain only strings.");
		}
		if (!item.trim()) {
			throw new Error("Upload paths must not contain empty paths.");
		}
		return item;
	});
}

function normalizeConflictPolicy(value: unknown): ConflictPolicy {
	if (value !== "ask" && value !== "overwrite" && value !== "skip" && value !== "rename" && value !== "cancel") {
		throw new Error("Download conflict policy is invalid.");
	}
	return value;
}

function normalizeDownloadDestinationKind(value: unknown): DownloadRequest["destinationKind"] {
	if (value === undefined) {
		return undefined;
	}
	if (value !== "directory" && value !== "file") {
		throw new Error("Download destination kind is invalid.");
	}
	return value;
}

function normalizeDownloadPathLayout(value: unknown): DownloadPathLayout | undefined {
	if (value === undefined) {
		return undefined;
	}
	if (value !== "selection" && value !== "bucket") {
		throw new Error("Download path layout is invalid.");
	}
	return value;
}

export interface TagEditInput {
	connectionId: ConnectionId;
	bucket: string;
	key: string;
	tags: Record<string, string>;
}

export interface DeleteInput {
	connectionId: ConnectionId;
	bucket: string;
	keys: string[];
	prefixes: string[];
}

export function normalizeTagEditInput(input: unknown): TagEditInput {
	if (!isRecord(input)) {
		throw new Error("Tag edit input must be an object.");
	}
	return {
		connectionId: normalizeRequiredString(input.connectionId, "Connection id") as ConnectionId,
		bucket: normalizeRequiredString(input.bucket, "Bucket"),
		key: normalizeNonEmptyString(input.key, "Object key"),
		tags: normalizeStringRecord(input.tags, "Tags", { rejectEmptyKeys: false }),
	};
}

export function normalizeDeleteInput(input: unknown): DeleteInput {
	if (!isRecord(input)) {
		throw new Error("Delete input must be an object.");
	}
	const request: DeleteInput = {
		connectionId: normalizeRequiredString(input.connectionId, "Connection id") as ConnectionId,
		bucket: normalizeRequiredString(input.bucket, "Bucket"),
		keys: normalizeObjectKeyArray(input.keys, "Delete keys"),
		prefixes: normalizePrefixArray(input.prefixes, "Delete prefixes"),
	};
	if (request.keys.length === 0 && request.prefixes.length === 0) {
		throw new Error("Delete request must include at least one key or prefix.");
	}
	return request;
}

export function normalizeMetadataRewriteInput(input: unknown): MetadataRewriteInput {
	if (!isRecord(input)) {
		throw new Error("Metadata rewrite input must be an object.");
	}
	return {
		connectionId: normalizeRequiredString(input.connectionId, "Connection id") as ConnectionId,
		bucket: normalizeRequiredString(input.bucket, "Bucket"),
		key: normalizeNonEmptyString(input.key, "Object key"),
		storageClass: normalizeOptionalTrimmedString(input.storageClass),
		contentType: normalizeOptionalTrimmedString(input.contentType),
		contentDisposition: normalizeOptionalTrimmedString(input.contentDisposition),
		contentEncoding: normalizeOptionalTrimmedString(input.contentEncoding),
		cacheControl: normalizeOptionalTrimmedString(input.cacheControl),
		userMetadata: normalizeStringRecord(input.userMetadata, "User metadata", {
			rejectEmptyKeys: true,
			trimKeys: true,
			caseInsensitiveKeys: true,
			normalizeKey: normalizeUserMetadataKey,
		}),
	};
}

export function normalizeRenamePlan(input: unknown): RenamePlan {
	if (!isRecord(input)) {
		throw new Error("Rename plan must be an object.");
	}
	const plan: RenamePlan = {
		operation: normalizeRemoteCopyMode(input.operation),
		sourceBucket: normalizeRequiredString(input.sourceBucket, "Source bucket"),
		destinationBucket: normalizeRequiredString(input.destinationBucket, "Destination bucket"),
		remoteConflictPolicy: normalizeRemoteConflictPolicy(input.remoteConflictPolicy),
		items: normalizeRenamePlanItems(input.items),
		requiresMultipartCopy: normalizeRequiredBoolean(input.requiresMultipartCopy, "Requires multipart copy"),
		warning: normalizeRequiredString(input.warning, "Rename warning"),
	};
	const sourcePrefix = normalizeOptionalPlanString(input.sourcePrefix, "Source prefix");
	if (sourcePrefix !== undefined) {
		plan.sourcePrefix = sourcePrefix;
	}
	const destinationPrefix = normalizeOptionalPlanString(input.destinationPrefix, "Destination prefix");
	if (destinationPrefix !== undefined) {
		plan.destinationPrefix = destinationPrefix;
	}
	const prefixItems = normalizeRenamePrefixPlanItems(input.prefixItems);
	if (prefixItems !== undefined) {
		plan.prefixItems = prefixItems;
	}
	const shouldDeleteOriginals = plan.operation === "move";
	if (plan.items.some((item) => item.deleteOriginalAfterCopy !== shouldDeleteOriginals)) {
		throw new Error("Rename item delete behavior must match the remote copy operation.");
	}
	if (plan.items.length === 0 && (plan.prefixItems?.length ?? 0) === 0) {
		throw new Error("Rename plan must include at least one object or prefix.");
	}
	assertRenamePlanSafety(plan);
	return plan;
}

function normalizeRenamePlanItems(value: unknown): RenamePlanItem[] {
	if (!Array.isArray(value)) {
		throw new Error("Rename items must be an array.");
	}
	return value.map((item) => {
		if (!isRecord(item)) {
			throw new Error("Rename items must contain only objects.");
		}
		const normalized: RenamePlanItem = {
			sourceKey: normalizeNonEmptyString(item.sourceKey, "Object key"),
			destinationKey: normalizeNonEmptyString(item.destinationKey, "Destination object key"),
			deleteOriginalAfterCopy: normalizeDeleteOriginalAfterCopy(item.deleteOriginalAfterCopy),
		};
		const size = normalizeOptionalObjectSize(item.size);
		if (size !== undefined) {
			normalized.size = size;
		}
		return normalized;
	});
}

function normalizeRemoteCopyMode(value: unknown): RenamePlan["operation"] {
	if (value === undefined) {
		return "move";
	}
	if (value !== "copy" && value !== "move") {
		throw new Error("Remote copy operation is invalid.");
	}
	return value;
}

function normalizeRenamePrefixPlanItems(value: unknown): RenamePrefixPlanItem[] | undefined {
	if (value === undefined) {
		return undefined;
	}
	if (!Array.isArray(value)) {
		throw new Error("Rename prefix items must be an array.");
	}
	return value.map((item) => {
		if (!isRecord(item)) {
			throw new Error("Rename prefix items must contain only objects.");
		}
		return {
			sourcePrefix: normalizeNonEmptyString(item.sourcePrefix, "Source prefix"),
			destinationPrefix: normalizeStringValue(item.destinationPrefix, "Destination prefix"),
		};
	});
}

function normalizeDeleteOriginalAfterCopy(value: unknown): boolean {
	if (typeof value !== "boolean") {
		throw new Error("Rename items must declare whether to delete the original after copy.");
	}
	return value;
}

function normalizeOptionalPlanString(value: unknown, label: string): string | undefined {
	if (value === undefined) {
		return undefined;
	}
	if (typeof value !== "string") {
		throw new Error(`${label} must be a string.`);
	}
	if (!value.trim()) {
		throw new Error(`${label} must not be empty.`);
	}
	return value;
}

function normalizeOptionalObjectSize(value: unknown): number | undefined {
	if (value === undefined) {
		return undefined;
	}
	if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
		throw new Error("Object size must be a non-negative number.");
	}
	return value;
}

function normalizeRemoteConflictPolicy(value: unknown): RemoteConflictPolicy {
	if (value !== "overwrite" && value !== "skip" && value !== "cancel") {
		throw new Error("Remote conflict policy is invalid.");
	}
	return value;
}

function normalizeStringArray(value: unknown, label: string): string[] {
	if (!Array.isArray(value)) {
		throw new Error(`${label} must be an array.`);
	}
	return value.map((item) => {
		if (typeof item !== "string") {
			throw new Error(`${label} must contain only strings.`);
		}
		return item;
	});
}

function normalizePrefixArray(value: unknown, label: string): string[] {
	return normalizeStringArray(value, label).map((item) => {
		if (item.length === 0) {
			throw new Error(`${label} must not contain empty prefixes.`);
		}
		return item;
	});
}

function normalizeObjectKeyArray(value: unknown, label: string): string[] {
	if (!Array.isArray(value)) {
		throw new Error(`${label} must be an array.`);
	}
	return value.map((item) => {
		if (typeof item !== "string") {
			throw new Error(`${label} must contain only strings.`);
		}
		if (item.length === 0) {
			throw new Error(`${label} must not contain empty object keys.`);
		}
		return item;
	});
}

interface StringRecordOptions {
	rejectEmptyKeys: boolean;
	trimKeys?: boolean;
	caseInsensitiveKeys?: boolean;
	normalizeKey?: (key: string) => string;
}

function normalizeStringRecord(value: unknown, label: string, options: StringRecordOptions): Record<string, string> {
	if (!isRecord(value)) {
		throw new Error(`${label} must be an object.`);
	}
	const seenKeys = new Set<string>();
	const entries = Object.entries(value).map(([key, entryValue]) => {
		if (typeof entryValue !== "string") {
			throw new Error(`${label} values must be strings.`);
		}
		const trimmedKey = options.trimKeys ? key.trim() : key;
		const normalizedKey = options.normalizeKey ? options.normalizeKey(trimmedKey) : trimmedKey;
		if (options.rejectEmptyKeys && !normalizedKey) {
			throw new Error(`${label} keys must not be empty.`);
		}
		const comparableKey = options.caseInsensitiveKeys ? normalizedKey.toLowerCase() : normalizedKey;
		if (comparableKey && seenKeys.has(comparableKey)) {
			throw new Error(`${label} keys are case-insensitive and must be unique.`);
		}
		seenKeys.add(comparableKey);
		return [normalizedKey, entryValue] as const;
	});
	return Object.fromEntries(entries);
}
