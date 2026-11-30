import type {
	BucketSummary,
	ConnectionId,
	ConnectionMetadata,
	CreateObjectRequest,
	DeleteObjectOutcome,
	DirectJumpResult,
	FolderSizeInput,
	FolderSizeResult,
	HeadObjectDetails,
	ListPrefixInput,
	ListPrefixResult,
	MetadataRewriteInput,
	ObjectRow,
	PresignRequest,
	PresignResult,
	PreviewRequest,
	PreviewResult,
	ValidationResult,
} from "../../shared/types.js";
import type { ConfigStore } from "../config/configStore.js";
import type { Logger } from "../logging/logger.js";
import { normalizeRequiredString } from "../normalization.js";
import type { SecretStore } from "../security/secretStore.js";
import { deleteBucket, headBucket, listBuckets, rememberBucketRegion, testConnection } from "./s3Buckets.js";
import { type CopiedSourceIdentity, type CopyObjectResult, copyObject, deleteCopiedSource } from "./s3Copy.js";
import {
	type AdapterCopyInput,
	type AdapterPutObjectInput,
	normalizeAdapterBucketIdentity,
	normalizeAdapterConnectionId,
	normalizeAdapterCopyInput,
	normalizeAdapterCreateObjectInput,
	normalizeAdapterDeleteInput,
	normalizeAdapterDirectJumpInput,
	normalizeAdapterListPrefixInput,
	normalizeAdapterMetadataRewriteInput,
	normalizeAdapterObjectIdentity,
	normalizeAdapterPresignRequest,
	normalizeAdapterPreviewRequest,
	normalizeAdapterPutObjectInput,
	normalizeAdapterRecursiveListInput,
	normalizeAdapterTags,
	normalizeMultipartCopyThresholdBytes,
	type S3OperationOptions,
} from "./s3Inputs.js";
import { calculateFolderSize, listObjectsRecursive, listPrefix, type RecursiveObjectSummary } from "./s3Listing.js";
import { bucketVersioning, getTags, putTags, rewriteMetadata } from "./s3Metadata.js";
import { createObject, deleteObjects, putObject } from "./s3Objects.js";
import { preview } from "./s3Preview.js";
import { directJump, headObject, presign } from "./s3Read.js";
import { type S3ClientBundle, S3Runtime } from "./s3Runtime.js";

export interface S3AdapterOptions {
	multipartCopyThresholdBytes?: number;
}

/**
 * The main process's S3 surface. Each method validates and normalizes its
 * arguments, then runs one operation against the shared runtime; operations
 * therefore only ever see normalized input, including when they call each other.
 */
export class S3Adapter {
	private readonly runtime: S3Runtime;
	private readonly multipartCopyThresholdBytes: number;

	constructor(configStore: ConfigStore, secretStore: SecretStore, logger: Logger, options: S3AdapterOptions = {}) {
		this.runtime = new S3Runtime(configStore, secretStore, logger);
		this.multipartCopyThresholdBytes = normalizeMultipartCopyThresholdBytes(options.multipartCopyThresholdBytes);
	}

	async testConnection(connectionId: ConnectionId): Promise<ValidationResult> {
		return testConnection(this.runtime, connectionId);
	}

	async listBuckets(connectionId: ConnectionId): Promise<BucketSummary[]> {
		return listBuckets(this.runtime, normalizeAdapterConnectionId(connectionId));
	}

	async headBucket(connectionId: ConnectionId, bucket: string): Promise<void> {
		return headBucket(this.runtime, normalizeAdapterBucketIdentity({ connectionId, bucket }));
	}

	async deleteBucket(connectionId: ConnectionId, bucket: string): Promise<void> {
		return deleteBucket(this.runtime, normalizeAdapterBucketIdentity({ connectionId, bucket }));
	}

	async listPrefix(input: ListPrefixInput, options: S3OperationOptions = {}): Promise<ListPrefixResult> {
		return listPrefix(this.runtime, normalizeAdapterListPrefixInput(input), options);
	}

	async calculateFolderSize(input: FolderSizeInput, options: S3OperationOptions = {}): Promise<FolderSizeResult> {
		return calculateFolderSize(this.runtime, normalizeAdapterRecursiveListInput(input), options);
	}

	async headObject(
		connectionId: ConnectionId,
		bucket: string,
		key: string,
		includeTags = false,
		options: S3OperationOptions = {},
	): Promise<HeadObjectDetails> {
		return headObject(
			this.runtime,
			normalizeAdapterObjectIdentity({ connectionId, bucket, key }),
			includeTags,
			options,
		);
	}

	async directJump(connectionId: ConnectionId, bucket: string, input: string): Promise<DirectJumpResult> {
		return directJump(this.runtime, normalizeAdapterDirectJumpInput({ connectionId, bucket, input }));
	}

	async preview(request: PreviewRequest, options: S3OperationOptions = {}): Promise<PreviewResult> {
		return preview(this.runtime, normalizeAdapterPreviewRequest(request), options);
	}

	async presign(request: PresignRequest): Promise<PresignResult> {
		return presign(this.runtime, normalizeAdapterPresignRequest(request));
	}

	async deleteObjects(
		connectionId: ConnectionId,
		bucket: string,
		keys: string[],
		options: S3OperationOptions = {},
	): Promise<DeleteObjectOutcome[]> {
		return deleteObjects(this.runtime, normalizeAdapterDeleteInput({ connectionId, bucket, keys }), options);
	}

	async deleteCopiedSource(
		connectionId: ConnectionId,
		bucket: string,
		key: string,
		sourceIdentity: CopiedSourceIdentity,
		options: S3OperationOptions = {},
	): Promise<DeleteObjectOutcome> {
		return deleteCopiedSource(
			this.runtime,
			normalizeAdapterObjectIdentity({ connectionId, bucket, key }),
			sourceIdentity,
			options,
		);
	}

	async *listObjectsRecursive(
		connectionId: ConnectionId,
		bucket: string,
		prefix: string,
		options: S3OperationOptions = {},
	): AsyncGenerator<RecursiveObjectSummary> {
		yield* listObjectsRecursive(
			this.runtime,
			normalizeAdapterRecursiveListInput({ connectionId, bucket, prefix }),
			options,
		);
	}

	async copyObject(input: AdapterCopyInput): Promise<CopyObjectResult> {
		return copyObject(this.runtime, normalizeAdapterCopyInput(input), this.multipartCopyThresholdBytes);
	}

	async createObject(input: CreateObjectRequest): Promise<ObjectRow> {
		return createObject(this.runtime, normalizeAdapterCreateObjectInput(input));
	}

	async putObject(input: AdapterPutObjectInput): Promise<void> {
		return putObject(this.runtime, normalizeAdapterPutObjectInput(input));
	}

	async getTags(
		connectionId: ConnectionId,
		bucket: string,
		key: string,
		options: S3OperationOptions = {},
	): Promise<Record<string, string>> {
		return getTags(this.runtime, normalizeAdapterObjectIdentity({ connectionId, bucket, key }), options);
	}

	async putTags(
		connectionId: ConnectionId,
		bucket: string,
		key: string,
		tags: Record<string, string>,
		options: S3OperationOptions = {},
	): Promise<void> {
		const validTags = normalizeAdapterTags(tags);
		return putTags(this.runtime, normalizeAdapterObjectIdentity({ connectionId, bucket, key }), validTags, options);
	}

	async rewriteMetadata(input: MetadataRewriteInput & S3OperationOptions): Promise<void> {
		return rewriteMetadata(this.runtime, normalizeAdapterMetadataRewriteInput(input));
	}

	async bucketVersioning(
		connectionId: ConnectionId,
		bucket: string,
		options: S3OperationOptions = {},
	): Promise<string | undefined> {
		return bucketVersioning(this.runtime, normalizeAdapterBucketIdentity({ connectionId, bucket }), options);
	}

	async rememberBucketRegion(
		connectionId: ConnectionId,
		bucket: unknown,
		region: unknown,
	): Promise<ConnectionMetadata> {
		const identity = normalizeAdapterBucketIdentity({ connectionId, bucket });
		return rememberBucketRegion(this.runtime, identity, normalizeRequiredString(region, "Region"));
	}

	invalidateClientCache(connectionId?: ConnectionId): void {
		this.runtime.invalidate(connectionId === undefined ? undefined : normalizeAdapterConnectionId(connectionId));
	}

	async bundle(connectionId: ConnectionId, bucket?: string): Promise<S3ClientBundle> {
		return this.runtime.bundle(
			normalizeAdapterConnectionId(connectionId),
			bucket === undefined ? undefined : normalizeRequiredString(bucket, "Bucket"),
		);
	}
}
