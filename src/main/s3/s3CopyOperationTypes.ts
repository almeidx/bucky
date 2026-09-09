import type { S3Client, StorageClass as S3StorageClass } from "@aws-sdk/client-s3";
import type { S3OperationOptions } from "./s3AdapterIdentityInputs.js";
import type { ProviderCapabilities } from "./s3CopyCapabilities.js";

export interface CopyObjectClients {
  sourceClient: S3Client;
  destinationClient: S3Client;
}

export interface CopiedSourceIdentity {
  etag: string;
  size: number;
  versionId?: string;
}

export interface CopyObjectResult {
  sourceIdentity?: CopiedSourceIdentity;
}

export interface CopyObjectIdentity {
  sourceBucket: string;
  sourceKey: string;
  destinationBucket: string;
  destinationKey: string;
}

export interface CopySdkRunner {
  runSdk<T>(fn: () => Promise<T>): Promise<T>;
}

export interface ClientSideCopyOptions extends S3OperationOptions, CopySdkRunner {
  preserveSourceHeaders?: boolean;
  contentType?: string;
  contentDisposition?: string;
  contentEncoding?: string;
  cacheControl?: string;
  metadata?: Record<string, string>;
  storageClass?: S3StorageClass;
}

export interface MultipartCopyOptions extends S3OperationOptions, CopySdkRunner {
  capabilities: ProviderCapabilities;
}
