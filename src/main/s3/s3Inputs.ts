import { Readable } from "node:stream";
import { SINGLE_COPY_LIMIT_BYTES } from "../../shared/constants.js";
import { isRecord } from "../../shared/guards.js";
import { createObjectKey } from "../../shared/modelCreateObject.js";
import {
	isBlockingMetadataRewriteWarning,
	validateMetadataRewrite,
	validateObjectTags,
} from "../../shared/modelMetadata.js";
import type {
	ConnectionId,
	CreateObjectRequest,
	ListPrefixInput,
	MetadataRewriteInput,
	PresignRequest,
	PreviewRequest,
} from "../../shared/types.js";
import {
	normalizeCreateObjectKind,
	normalizeNonEmptyString,
	normalizeRequiredString,
	normalizeStringValue,
} from "../normalization.js";

export interface S3OperationOptions {
	abortSignal?: AbortSignal;
}

export interface AdapterBucketIdentity {
	connectionId: ConnectionId;
	bucket: string;
}

export interface AdapterObjectIdentity extends AdapterBucketIdentity {
	key: string;
}

export type AdapterRecursiveListInput = Pick<ListPrefixInput, "connectionId" | "bucket" | "prefix">;

export interface AdapterDirectJumpInput extends AdapterBucketIdentity {
	input: string;
}

export interface AdapterCopyInput {
	connectionId: ConnectionId;
	sourceBucket: string;
	sourceKey: string;
	destinationBucket: string;
	destinationKey: string;
	size?: number;
	captureSourceIdentity?: boolean;
	abortSignal?: AbortSignal;
}

export interface AdapterPutObjectInput {
	connectionId: ConnectionId;
	bucket: string;
	key: string;
	body: Readable;
	size?: number;
	abortSignal?: AbortSignal;
}

export interface AdapterDeleteInput {
	connectionId: ConnectionId;
	bucket: string;
	keys: string[];
}

export function normalizeAdapterConnectionId(value: unknown): ConnectionId {
	return normalizeRequiredString(value, "Connection id") as ConnectionId;
}

export function normalizeAdapterBucketIdentity(input: {
	connectionId?: unknown;
	bucket?: unknown;
}): AdapterBucketIdentity {
	return {
		connectionId: normalizeAdapterConnectionId(input.connectionId),
		bucket: normalizeRequiredString(input.bucket, "Bucket"),
	};
}

export function normalizeAdapterObjectIdentity(input: {
	connectionId?: unknown;
	bucket?: unknown;
	key?: unknown;
}): AdapterObjectIdentity {
	return {
		...normalizeAdapterBucketIdentity(input),
		key: normalizeNonEmptyString(input.key, "Object key"),
	};
}

export function normalizeMultipartCopyThresholdBytes(value: unknown): number {
	if (typeof value !== "number" || !Number.isFinite(value) || value < 1) {
		return SINGLE_COPY_LIMIT_BYTES;
	}
	return Math.min(SINGLE_COPY_LIMIT_BYTES, Math.floor(value));
}

export function normalizeAdapterPresignRequest(input: unknown): PresignRequest {
	if (!isRecord(input)) {
		throw new Error("Presign request must be an object.");
	}
	const identity = normalizeAdapterObjectIdentity(input);
	const request: PresignRequest = {
		...identity,
		expiresInSeconds: typeof input.expiresInSeconds === "number" ? input.expiresInSeconds : Number.NaN,
	};
	if (typeof input.filename === "string") {
		request.filename = input.filename;
	}
	return request;
}

export function normalizeAdapterPreviewRequest(input: unknown): PreviewRequest {
	if (!isRecord(input)) {
		throw new Error("Preview request must be an object.");
	}
	return normalizeAdapterObjectIdentity(input);
}

export function normalizeAdapterListPrefixInput(input: unknown): ListPrefixInput {
	if (!isRecord(input)) {
		throw new Error("Prefix list input must be an object.");
	}
	const normalized: ListPrefixInput = normalizeAdapterRecursiveListInput(input);
	if (input.continuationToken !== undefined) {
		if (typeof input.continuationToken !== "string" || input.continuationToken.trim().length === 0) {
			throw new Error("Continuation token must be a non-empty string.");
		}
		normalized.continuationToken = input.continuationToken.trim();
	}
	return normalized;
}

export function normalizeAdapterRecursiveListInput(input: {
	connectionId?: unknown;
	bucket?: unknown;
	prefix?: unknown;
}): AdapterRecursiveListInput {
	return {
		...normalizeAdapterBucketIdentity(input),
		prefix: normalizeStringValue(input.prefix, "Prefix"),
	};
}

export function normalizeAdapterDirectJumpInput(input: {
	connectionId?: unknown;
	bucket?: unknown;
	input?: unknown;
}): AdapterDirectJumpInput {
	if (typeof input.input !== "string") {
		throw new Error("Path must be a string.");
	}
	return {
		...normalizeAdapterBucketIdentity(input),
		input: input.input,
	};
}

export function normalizeAdapterCreateObjectInput(input: CreateObjectRequest): CreateObjectRequest {
	const kind = normalizeCreateObjectKind(input.kind);
	const identity = normalizeAdapterObjectIdentity({
		connectionId: input.connectionId,
		bucket: input.bucket,
		key: createObjectKey(input.prefix, input.name, kind),
	});
	if (input.conflictPolicy !== "cancel") {
		throw new Error("Create object conflict policy must be cancel.");
	}
	return {
		connectionId: identity.connectionId,
		bucket: identity.bucket,
		prefix: input.prefix,
		name: input.name,
		kind,
		conflictPolicy: "cancel",
	};
}

export function normalizeAdapterCopyInput(input: AdapterCopyInput): AdapterCopyInput {
	const source = normalizeAdapterObjectIdentity({
		connectionId: input.connectionId,
		bucket: input.sourceBucket,
		key: input.sourceKey,
	});
	const destination = normalizeAdapterObjectIdentity({
		connectionId: source.connectionId,
		bucket: input.destinationBucket,
		key: input.destinationKey,
	});
	return {
		connectionId: source.connectionId,
		sourceBucket: source.bucket,
		sourceKey: source.key,
		destinationBucket: destination.bucket,
		destinationKey: destination.key,
		size: input.size,
		...(input.captureSourceIdentity ? { captureSourceIdentity: true } : {}),
		abortSignal: input.abortSignal,
	};
}

export function normalizeAdapterPutObjectInput(input: AdapterPutObjectInput): AdapterPutObjectInput {
	const identity = normalizeAdapterObjectIdentity(input);
	if (!(input.body instanceof Readable)) {
		throw new Error("Upload body must be a readable stream.");
	}
	const normalized: AdapterPutObjectInput = {
		...identity,
		body: input.body,
		abortSignal: input.abortSignal,
	};
	if (input.size !== undefined) {
		if (typeof input.size !== "number" || !Number.isFinite(input.size) || input.size < 0) {
			throw new Error("Upload size must be a non-negative number.");
		}
		normalized.size = input.size;
	}
	return normalized;
}

export function normalizeAdapterDeleteInput(input: AdapterDeleteInput): AdapterDeleteInput {
	const identity = normalizeAdapterBucketIdentity(input);
	if (!Array.isArray(input.keys)) {
		throw new Error("Delete keys must be an array.");
	}
	if (input.keys.length === 0) {
		throw new Error("Delete keys must not be empty.");
	}
	return {
		...identity,
		keys: input.keys.map((key) => normalizeNonEmptyString(key, "Object key")),
	};
}

export function normalizeAdapterTags(tags: Record<string, string>): Record<string, string> {
	const warnings = validateObjectTags(tags);
	if (warnings.length > 0) {
		throw new Error(warnings.join(" "));
	}
	return tags;
}

export function normalizeAdapterMetadataRewriteInput<T extends MetadataRewriteInput>(input: T): T {
	const warnings = validateMetadataRewrite(input).filter(isBlockingMetadataRewriteWarning);
	if (warnings.length > 0) {
		throw new Error(warnings.join(" "));
	}
	return { ...input, ...normalizeAdapterObjectIdentity(input) };
}
