import type { S3AdapterHostContext } from "./s3AdapterHostContext.js";
import type { S3DirectJumpHost } from "./s3DirectJumpOperations.js";
import type { S3HeadObjectHost } from "./s3HeadObjectOperations.js";
import type { S3ObjectCopyHost } from "./s3ObjectCopyOperations.js";
import type { S3ObjectDataHost } from "./s3ObjectDataOperations.js";
import type { S3ObjectMetadataHost } from "./s3ObjectMetadataOperations.js";
import type { S3PresignHost } from "./s3PresignOperations.js";
import type { S3PreviewOperationsHost } from "./s3PreviewOperations.js";

export function createHeadObjectHost(ctx: S3AdapterHostContext): S3HeadObjectHost {
  return {
    bundle: ctx.bundle,
    runSdk: ctx.runSdk,
    bucketVersioning: ctx.bucketVersioning,
    getTags: ctx.getTags,
  };
}

export function createPreviewOperationsHost(ctx: S3AdapterHostContext): S3PreviewOperationsHost {
  return {
    bundle: ctx.bundle,
    runSdk: ctx.runSdk,
    headObject: ctx.headObject,
  };
}

export function createDirectJumpHost(ctx: S3AdapterHostContext): S3DirectJumpHost {
  return {
    listPrefix: ctx.listPrefix,
    headObject: ctx.headObject,
  };
}

export function createPresignHost(ctx: S3AdapterHostContext): S3PresignHost {
  return {
    bundle: ctx.bundle,
  };
}

export function createObjectDataHost(ctx: S3AdapterHostContext): S3ObjectDataHost {
  return {
    bundle: ctx.bundle,
    runSdk: ctx.runSdk,
  };
}

export function createObjectCopyHost(ctx: S3AdapterHostContext): S3ObjectCopyHost {
  return {
    bundle: ctx.bundle,
    runSdk: ctx.runSdk,
    multipartCopyThresholdBytes: ctx.multipartCopyThresholdBytes,
  };
}

export function createObjectMetadataHost(ctx: S3AdapterHostContext): S3ObjectMetadataHost {
  return {
    bundle: ctx.bundle,
    runSdk: ctx.runSdk,
  };
}
