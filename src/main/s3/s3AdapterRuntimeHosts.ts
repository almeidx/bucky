import {
  type BucketSummary,
  type ConnectionId,
  type HeadObjectDetails,
  type ListPrefixInput,
  type ListPrefixResult,
} from "../../shared/types.js";
import { type ConfigStore } from "../config/configStore.js";
import { type Logger } from "../logging/logger.js";
import {
  markSuccessfulOperation,
  type S3AdapterConnectionStateHost,
} from "./s3AdapterConnectionState.js";
import { type S3AdapterHostContext } from "./s3AdapterHostContext.js";
import { type S3OperationOptions } from "./s3AdapterInputs.js";
import {
  createDirectJumpHost,
  createHeadObjectHost,
  createObjectCopyHost,
  createObjectDataHost,
  createObjectMetadataHost,
  createPresignHost,
  createPreviewOperationsHost,
} from "./s3AdapterObjectHosts.js";
import { type S3BucketOperationsHost } from "./s3BucketOperations.js";
import { type S3ClientBundle } from "./s3ClientFactory.js";
import { type S3DirectJumpHost } from "./s3DirectJumpOperations.js";
import { type S3HeadObjectHost } from "./s3HeadObjectOperations.js";
import { type S3ObjectCopyHost } from "./s3ObjectCopyOperations.js";
import { type S3ObjectDataHost } from "./s3ObjectDataOperations.js";
import { type S3ObjectMetadataHost } from "./s3ObjectMetadataOperations.js";
import { type S3PrefixListingHost } from "./s3PrefixListingOperations.js";
import { type S3PresignHost } from "./s3PresignOperations.js";
import { type S3PreviewOperationsHost } from "./s3PreviewOperations.js";

export interface S3AdapterFacadeBoundary {
  listBuckets(connectionId: ConnectionId): Promise<BucketSummary[]>;
  listPrefix(input: ListPrefixInput, options?: S3OperationOptions): Promise<ListPrefixResult>;
  headObject(
    connectionId: ConnectionId,
    bucket: string,
    key: string,
    includeTags?: boolean,
    options?: S3OperationOptions,
  ): Promise<HeadObjectDetails>;
  bucketVersioning(
    connectionId: ConnectionId,
    bucket: string,
    options?: S3OperationOptions,
  ): Promise<string | undefined>;
  getTags(
    connectionId: ConnectionId,
    bucket: string,
    key: string,
    options?: S3OperationOptions,
  ): Promise<Record<string, string>>;
}

export interface S3AdapterRuntimeHostsOptions {
  configStore: ConfigStore;
  logger: Logger;
  multipartCopyThresholdBytes: number;
  bundle(connectionId: ConnectionId, bucket?: string): Promise<S3ClientBundle>;
  runSdk<T>(connectionId: ConnectionId, fn: () => Promise<T>): Promise<T>;
}

export class S3AdapterRuntimeHosts {
  constructor(private readonly options: S3AdapterRuntimeHostsOptions) {}

  bucketOperationsHost(facade: S3AdapterFacadeBoundary): S3BucketOperationsHost {
    return createBucketOperationsHost(this.hostContext(facade));
  }

  prefixListingHost(facade: S3AdapterFacadeBoundary): S3PrefixListingHost {
    return createPrefixListingHost(this.hostContext(facade));
  }

  headObjectHost(facade: S3AdapterFacadeBoundary): S3HeadObjectHost {
    return createHeadObjectHost(this.hostContext(facade));
  }

  previewOperationsHost(facade: S3AdapterFacadeBoundary): S3PreviewOperationsHost {
    return createPreviewOperationsHost(this.hostContext(facade));
  }

  directJumpHost(facade: S3AdapterFacadeBoundary): S3DirectJumpHost {
    return createDirectJumpHost(this.hostContext(facade));
  }

  presignHost(facade: S3AdapterFacadeBoundary): S3PresignHost {
    return createPresignHost(this.hostContext(facade));
  }

  objectDataHost(facade: S3AdapterFacadeBoundary): S3ObjectDataHost {
    return createObjectDataHost(this.hostContext(facade));
  }

  objectCopyHost(facade: S3AdapterFacadeBoundary): S3ObjectCopyHost {
    return createObjectCopyHost(this.hostContext(facade));
  }

  objectMetadataHost(facade: S3AdapterFacadeBoundary): S3ObjectMetadataHost {
    return createObjectMetadataHost(this.hostContext(facade));
  }

  connectionStateHost(facade: S3AdapterFacadeBoundary): S3AdapterConnectionStateHost {
    return createConnectionStateHost(this.hostContext(facade));
  }

  private hostContext(facade: S3AdapterFacadeBoundary): S3AdapterHostContext {
    return {
      configStore: this.options.configStore,
      logger: this.options.logger,
      multipartCopyThresholdBytes: this.options.multipartCopyThresholdBytes,
      bundle: (connectionId, bucket) => this.options.bundle(connectionId, bucket),
      runSdk: (connectionId, fn) => this.options.runSdk(connectionId, fn),
      listBuckets: (connectionId) => facade.listBuckets(connectionId),
      listPrefix: (input, options) => facade.listPrefix(input, options),
      headObject: (connectionId, bucket, key, includeTags, options) =>
        facade.headObject(connectionId, bucket, key, includeTags, options),
      bucketVersioning: (connectionId, bucket, options) =>
        facade.bucketVersioning(connectionId, bucket, options),
      getTags: (connectionId, bucket, key, options) =>
        facade.getTags(connectionId, bucket, key, options),
    };
  }
}

export function createBucketOperationsHost(ctx: S3AdapterHostContext): S3BucketOperationsHost {
  return {
    bundle: ctx.bundle,
    runSdk: ctx.runSdk,
    addDiagnostic: (entry) => {
      ctx.logger.addDiagnostic(entry);
    },
  };
}

export function createPrefixListingHost(ctx: S3AdapterHostContext): S3PrefixListingHost {
  return {
    bundle: ctx.bundle,
    runSdk: ctx.runSdk,
    addDiagnostic: (entry) => {
      ctx.logger.addDiagnostic(entry);
    },
    markSuccessfulOperation: (connection, message) =>
      markSuccessfulOperation(createConnectionStateHost(ctx), connection, message),
  };
}

export function createConnectionStateHost(ctx: S3AdapterHostContext): S3AdapterConnectionStateHost {
  return {
    configStore: ctx.configStore,
    logger: ctx.logger,
    bundle: (connectionId) => ctx.bundle(connectionId),
    listBuckets: ctx.listBuckets,
  };
}
