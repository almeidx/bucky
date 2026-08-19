import {
  type BucketSummary,
  type ConnectionId,
  type ConnectionMetadata,
  type CreateObjectRequest,
  type DeleteObjectOutcome,
  type DirectJumpResult,
  type FolderSizeInput,
  type FolderSizeResult,
  type HeadObjectDetails,
  type ListPrefixInput,
  type ListPrefixResult,
  type MetadataRewriteInput,
  type ObjectRow,
  type PresignRequest,
  type PresignResult,
  type PreviewRequest,
  type PreviewResult,
  type ValidationResult,
} from "../../shared/types.js";
import { type ConfigStore } from "../config/configStore.js";
import { type Logger } from "../logging/logger.js";
import { type SecretStore } from "../security/secretStore.js";
import {
  rememberBucketRegionOperation,
  testConnectionOperation,
} from "./s3AdapterConnectionState.js";
import {
  deleteObjectsFacade,
  listObjectsRecursiveFacade,
  putObjectFacade,
} from "./s3AdapterFacadeData.js";
import {
  deleteBucketFacade,
  headBucketFacade,
  listBucketsFacade,
  listPrefixFacade,
} from "./s3AdapterFacadeListing.js";
import {
  bucketVersioningFacade,
  getTagsFacade,
  putTagsFacade,
  rewriteMetadataFacade,
} from "./s3AdapterFacadeMetadata.js";
import {
  directJumpFacade,
  headObjectFacade,
  presignFacade,
  previewFacade,
} from "./s3AdapterFacadeObjectRead.js";
import {
  type AdapterCopyInput,
  type AdapterPutObjectInput,
  normalizeAdapterRecursiveListInput,
  type S3OperationOptions,
} from "./s3AdapterInputs.js";
import {
  type S3AdapterFacadeBoundary,
  S3AdapterRuntime,
  type S3AdapterRuntimeOptions,
} from "./s3AdapterRuntime.js";
import { type S3ClientBundle } from "./s3ClientFactory.js";
import { createObjectOperation } from "./s3CreateObjectOperations.js";
import { copyObjectOperation } from "./s3ObjectCopyOperations.js";
import { type RecursiveObjectSummary } from "./s3ObjectDataOperationTypes.js";

export interface S3AdapterOptions extends S3AdapterRuntimeOptions {}

export class S3Adapter {
  private readonly runtime: S3AdapterRuntime;

  constructor(
    configStore: ConfigStore,
    secretStore: SecretStore,
    logger: Logger,
    options: S3AdapterOptions = {},
  ) {
    this.runtime = new S3AdapterRuntime(configStore, secretStore, logger, options);
  }

  async testConnection(connectionId: ConnectionId): Promise<ValidationResult> {
    return testConnectionFacade(this.runtime, this, connectionId);
  }

  async listBuckets(connectionId: ConnectionId): Promise<BucketSummary[]> {
    return listBucketsFacade(this.runtime, this, connectionId);
  }

  async headBucket(connectionId: ConnectionId, bucket: string): Promise<void> {
    return headBucketFacade(this.runtime, this, connectionId, bucket);
  }

  async deleteBucket(connectionId: ConnectionId, bucket: string): Promise<void> {
    return deleteBucketFacade(this.runtime, this, connectionId, bucket);
  }

  async listPrefix(
    input: ListPrefixInput,
    options: S3OperationOptions = {},
  ): Promise<ListPrefixResult> {
    return listPrefixFacade(this.runtime, this, input, options);
  }

  async calculateFolderSize(
    input: FolderSizeInput,
    options: S3OperationOptions = {},
  ): Promise<FolderSizeResult> {
    return calculateFolderSizeOperation(this, input, options);
  }

  async headObject(
    connectionId: ConnectionId,
    bucket: string,
    key: string,
    includeTags = false,
    options: S3OperationOptions = {},
  ): Promise<HeadObjectDetails> {
    return headObjectFacade(this.runtime, this, connectionId, bucket, key, includeTags, options);
  }

  async directJump(
    connectionId: ConnectionId,
    bucket: string,
    input: string,
  ): Promise<DirectJumpResult> {
    return directJumpFacade(this.runtime, this, connectionId, bucket, input);
  }

  async preview(request: PreviewRequest, options: S3OperationOptions = {}): Promise<PreviewResult> {
    return previewFacade(this.runtime, this, request, options);
  }

  async presign(request: PresignRequest): Promise<PresignResult> {
    return presignFacade(this.runtime, this, request);
  }

  async deleteObjects(
    connectionId: ConnectionId,
    bucket: string,
    keys: string[],
    options: S3OperationOptions = {},
  ): Promise<DeleteObjectOutcome[]> {
    return deleteObjectsFacade(this.runtime, this, connectionId, bucket, keys, options);
  }

  async *listObjectsRecursive(
    connectionId: ConnectionId,
    bucket: string,
    prefix: string,
    options: S3OperationOptions = {},
  ): AsyncGenerator<RecursiveObjectSummary> {
    yield* listObjectsRecursiveFacade(this.runtime, this, connectionId, bucket, prefix, options);
  }

  async copyObject(input: AdapterCopyInput): Promise<void> {
    return copyObjectFacade(this.runtime, this, input);
  }

  async createObject(input: CreateObjectRequest): Promise<ObjectRow> {
    return createObjectFacade(this.runtime, this, input);
  }

  async putObject(input: AdapterPutObjectInput): Promise<void> {
    return putObjectFacade(this.runtime, this, input);
  }

  async getTags(
    connectionId: ConnectionId,
    bucket: string,
    key: string,
    options: S3OperationOptions = {},
  ): Promise<Record<string, string>> {
    return getTagsFacade(this.runtime, this, connectionId, bucket, key, options);
  }

  async putTags(
    connectionId: ConnectionId,
    bucket: string,
    key: string,
    tags: Record<string, string>,
    options: S3OperationOptions = {},
  ): Promise<void> {
    return putTagsFacade(this.runtime, this, connectionId, bucket, key, tags, options);
  }

  async rewriteMetadata(input: MetadataRewriteInput & S3OperationOptions): Promise<void> {
    return rewriteMetadataFacade(this.runtime, this, input);
  }

  async bucketVersioning(
    connectionId: ConnectionId,
    bucket: string,
    options: S3OperationOptions = {},
  ): Promise<string | undefined> {
    return bucketVersioningFacade(this.runtime, this, connectionId, bucket, options);
  }

  async rememberBucketRegion(
    connectionId: ConnectionId,
    bucket: unknown,
    region: unknown,
  ): Promise<ConnectionMetadata> {
    const connection = await rememberBucketRegionFacade(
      this.runtime,
      this,
      connectionId,
      bucket,
      region,
    );
    this.runtime.invalidate(connectionId);
    return connection;
  }

  invalidateClientCache(connectionId?: ConnectionId): void {
    this.runtime.invalidate(connectionId);
  }

  async bundle(connectionId: ConnectionId, bucket?: string): Promise<S3ClientBundle> {
    return this.runtime.bundle(connectionId, bucket);
  }
}

export interface FolderSizeHost {
  listObjectsRecursive(
    connectionId: ConnectionId,
    bucket: string,
    prefix: string,
    options?: S3OperationOptions,
  ): AsyncGenerator<RecursiveObjectSummary>;
}

export async function calculateFolderSizeOperation(
  host: FolderSizeHost,
  input: FolderSizeInput,
  options: S3OperationOptions = {},
): Promise<FolderSizeResult> {
  const normalized = normalizeAdapterRecursiveListInput(input);
  let objectCount = 0;
  let totalBytes = 0;

  for await (const object of host.listObjectsRecursive(
    normalized.connectionId as ConnectionId,
    normalized.bucket,
    normalized.prefix,
    options,
  )) {
    if (options.abortSignal?.aborted) {
      break;
    }
    objectCount += 1;
    totalBytes += object.size ?? 0;
  }

  return {
    bucket: normalized.bucket,
    prefix: normalized.prefix,
    objectCount,
    totalBytes,
  };
}

export function testConnectionFacade(
  runtime: S3AdapterRuntime,
  facade: S3AdapterFacadeBoundary,
  connectionId: ConnectionId,
): Promise<ValidationResult> {
  return testConnectionOperation(runtime.hosts.connectionStateHost(facade), connectionId);
}

export function rememberBucketRegionFacade(
  runtime: S3AdapterRuntime,
  facade: S3AdapterFacadeBoundary,
  connectionId: ConnectionId,
  bucket: unknown,
  region: unknown,
): Promise<ConnectionMetadata> {
  return rememberBucketRegionOperation(
    runtime.hosts.connectionStateHost(facade),
    connectionId,
    bucket,
    region,
  );
}

export function copyObjectFacade(
  runtime: S3AdapterRuntime,
  facade: S3AdapterFacadeBoundary,
  input: AdapterCopyInput,
): Promise<void> {
  return copyObjectOperation(runtime.hosts.objectCopyHost(facade), input);
}

export function createObjectFacade(
  runtime: S3AdapterRuntime,
  facade: S3AdapterFacadeBoundary,
  input: CreateObjectRequest,
): Promise<ObjectRow> {
  return createObjectOperation(runtime.hosts.objectDataHost(facade), input);
}
