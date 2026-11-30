import { DEFAULT_PRESIGN_SECONDS, MAX_SIGV4_PRESIGN_SECONDS } from "../../shared/constants.js";
import { isRecord } from "../../shared/guards.js";
import { createObjectKey } from "../../shared/modelCreateObject.js";
import type {
	CreateObjectRequest,
	FolderSizeInput,
	ListPrefixInput,
	NormalizedIpcResult,
	PresignRequest,
	PreviewRequest,
} from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";
import { normalizeCreateObjectKind, normalizeRequiredString, normalizeStringValue } from "../normalization.js";
import { broadcastSnapshot, type IpcContext, type IpcHandlers } from "./ipcContext.js";
import { normalizeConnectionId, normalizeRequiredId } from "./ipcInputPrimitives.js";

export function browserHandlers(context: IpcContext) {
	const { s3 } = context;
	const prefixListRequests = new CancellableRequests();
	const previewRequests = new CancellableRequests();

	return {
		"bucket:list": (_event, id) => {
			const connectionId = normalizeConnectionId(id);
			return normalizedIpcResult("list buckets", () => s3.listBuckets(connectionId));
		},
		"bucket:delete": (_event, connectionId, bucket) => {
			const normalizedConnectionId = normalizeConnectionId(connectionId);
			const normalizedBucket = normalizeBucketName(bucket);
			return normalizedIpcResult("delete bucket", () => s3.deleteBucket(normalizedConnectionId, normalizedBucket));
		},
		"bucket:remember-region": async (_event, connectionId, bucket, region) => {
			await s3.rememberBucketRegion(
				normalizeConnectionId(connectionId),
				normalizeBucketName(bucket),
				normalizeRequiredString(region, "Region"),
			);
			return broadcastSnapshot(context);
		},
		"bucket:versioning": async (_event, connectionId, bucket) =>
			s3.bucketVersioning(normalizeConnectionId(connectionId), normalizeBucketName(bucket)),
		"prefix:list": (_event, input) => {
			const normalizedInput = normalizeListPrefixInput(input);
			return normalizedIpcResult("list prefix", () =>
				prefixListRequests.run(normalizedInput.requestId, (abortSignal) =>
					s3.listPrefix(normalizedInput, { abortSignal }),
				),
			);
		},
		"prefix:list:cancel": async (_event, requestId) => {
			prefixListRequests.cancel(normalizeRequiredRequestId(requestId));
		},
		"prefix:size": (_event, input) => {
			const normalizedInput = normalizeFolderSizeInput(input);
			return normalizedIpcResult("calculate folder size", () => s3.calculateFolderSize(normalizedInput));
		},
		"object:create": (_event, input) => {
			const normalizedInput = normalizeCreateObjectRequest(input);
			return normalizedIpcResult("create object", () => s3.createObject(normalizedInput));
		},
		"path:jump": async (_event, connectionId, bucket, path) =>
			s3.directJump(
				normalizeConnectionId(connectionId),
				normalizeBucketName(bucket),
				normalizeStringValue(path, "Path"),
			),
		"object:head": async (_event, connectionId, bucket, key, includeTags) =>
			s3.headObject(
				normalizeConnectionId(connectionId),
				normalizeBucketName(bucket),
				normalizeStringValue(key, "Object key"),
				includeTags === true,
			),
		"object:preview": async (_event, request) => {
			const normalizedRequest = normalizePreviewRequest(request);
			return previewRequests.run(normalizedRequest.requestId, (abortSignal) =>
				s3.preview(normalizedRequest, { abortSignal }),
			);
		},
		"object:preview:cancel": async (_event, requestId) => {
			previewRequests.cancel(normalizeRequiredRequestId(requestId));
		},
		"object:presign": async (_event, request) => s3.presign(normalizePresignRequest(request)),
	} satisfies Partial<IpcHandlers>;
}

async function normalizedIpcResult<T>(operation: string, action: () => Promise<T>): Promise<NormalizedIpcResult<T>> {
	try {
		return { ok: true, value: await action() };
	} catch (error) {
		return { ok: false, error: normalizeError(error, operation) };
	}
}

/** Requests the renderer tagged with an id, so a later cancel channel can abort them. */
class CancellableRequests {
	private readonly controllers = new Map<string, AbortController>();

	async run<T>(
		requestId: string | undefined,
		action: (abortSignal: AbortSignal | undefined) => Promise<T>,
	): Promise<T> {
		if (!requestId) {
			return action(undefined);
		}
		const controller = new AbortController();
		this.controllers.set(requestId, controller);
		try {
			return await action(controller.signal);
		} finally {
			if (this.controllers.get(requestId) === controller) {
				this.controllers.delete(requestId);
			}
		}
	}

	cancel(requestId: string): void {
		this.controllers.get(requestId)?.abort();
		this.controllers.delete(requestId);
	}
}

function normalizeBucketName(value: unknown): string {
	return normalizeRequiredString(value, "Bucket");
}

function normalizeRequiredRequestId(value: unknown): string {
	return normalizeRequiredId(value, "Request id must be a non-empty string.");
}

function normalizeOptionalRequestId(value: unknown): string | undefined {
	return value === undefined ? undefined : normalizeRequiredRequestId(value);
}

function normalizeListPrefixInput(input: unknown): ListPrefixInput {
	if (!isRecord(input)) {
		throw new Error("Prefix list input must be an object.");
	}
	const request: ListPrefixInput = {
		connectionId: normalizeConnectionId(input.connectionId),
		bucket: normalizeBucketName(input.bucket),
		prefix: normalizeStringValue(input.prefix, "Prefix"),
	};
	if (input.continuationToken !== undefined) {
		request.continuationToken = normalizeRequiredId(
			input.continuationToken,
			"Continuation token must be a non-empty string.",
		);
	}
	const requestId = normalizeOptionalRequestId(input.requestId);
	if (requestId) {
		request.requestId = requestId;
	}
	return request;
}

function normalizeFolderSizeInput(input: unknown): FolderSizeInput {
	if (!isRecord(input)) {
		throw new Error("Folder size input must be an object.");
	}
	return {
		connectionId: normalizeConnectionId(input.connectionId),
		bucket: normalizeBucketName(input.bucket),
		prefix: normalizeStringValue(input.prefix, "Prefix"),
	};
}

function normalizeCreateObjectRequest(input: unknown): CreateObjectRequest {
	if (!isRecord(input)) {
		throw new Error("Create object request input must be an object.");
	}
	const prefix = normalizeStringValue(input.prefix, "Prefix");
	const kind = normalizeCreateObjectKind(input.kind);
	const name = normalizeStringValue(input.name, "Name");
	// Throws for names the key builder rejects (slashes, reserved segments).
	createObjectKey(prefix, name, kind);
	if (input.conflictPolicy !== "cancel") {
		throw new Error("Create object conflict policy must be cancel.");
	}
	return {
		connectionId: normalizeConnectionId(input.connectionId),
		bucket: normalizeBucketName(input.bucket),
		prefix,
		name,
		kind,
		conflictPolicy: "cancel",
	};
}

function normalizePreviewRequest(input: unknown): PreviewRequest {
	if (!isRecord(input)) {
		throw new Error("Preview request input must be an object.");
	}
	const request: PreviewRequest = {
		connectionId: normalizeConnectionId(input.connectionId),
		bucket: normalizeBucketName(input.bucket),
		key: normalizeStringValue(input.key, "Object key"),
	};
	const requestId = normalizeOptionalRequestId(input.requestId);
	if (requestId) {
		request.requestId = requestId;
	}
	return request;
}

function normalizePresignRequest(input: unknown): PresignRequest {
	if (!isRecord(input)) {
		throw new Error("Presign request input must be an object.");
	}
	const request: PresignRequest = {
		connectionId: normalizeConnectionId(input.connectionId),
		bucket: normalizeBucketName(input.bucket),
		key: normalizeStringValue(input.key, "Object key"),
		expiresInSeconds: normalizePresignExpiry(input.expiresInSeconds),
	};
	if (typeof input.filename === "string") {
		request.filename = input.filename;
	}
	return request;
}

function normalizePresignExpiry(value: unknown): number {
	const parsed = Number(value);
	if (!Number.isFinite(parsed)) {
		return DEFAULT_PRESIGN_SECONDS;
	}
	return Math.max(1, Math.min(Math.floor(parsed), MAX_SIGV4_PRESIGN_SECONDS));
}
