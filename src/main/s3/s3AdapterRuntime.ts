import type { ConnectionId } from "../../shared/types.js";
import { ConnectionOperationLimiter } from "../operations/connectionOperationLimiter.js";
import type { ConfigStore } from "../config/configStore.js";
import type { Logger } from "../logging/logger.js";
import {
  normalizeAdapterConnectionId,
  normalizeAdapterRequiredString,
  normalizeMultipartCopyThresholdBytes,
} from "./s3AdapterInputs.js";
import { createS3ClientBundle, type S3ClientBundle } from "./s3ClientFactory.js";
import { S3AdapterRuntimeHosts } from "./s3AdapterRuntimeHosts.js";
import type { SecretStore } from "../security/secretStore.js";

export type { S3AdapterFacadeBoundary } from "./s3AdapterRuntimeHosts.js";

export interface S3AdapterRuntimeOptions {
  multipartCopyThresholdBytes?: number;
}

export class S3AdapterRuntime {
  readonly hosts: S3AdapterRuntimeHosts;

  private readonly limiter = new ConnectionOperationLimiter();
  private readonly multipartCopyThresholdBytes: number;

  constructor(
    private readonly configStore: ConfigStore,
    private readonly secretStore: SecretStore,
    private readonly logger: Logger,
    options: S3AdapterRuntimeOptions = {},
  ) {
    this.multipartCopyThresholdBytes = normalizeMultipartCopyThresholdBytes(
      options.multipartCopyThresholdBytes,
    );
    this.hosts = new S3AdapterRuntimeHosts({
      configStore,
      logger,
      multipartCopyThresholdBytes: this.multipartCopyThresholdBytes,
      bundle: (connectionId, bucket) => this.bundle(connectionId, bucket),
      runSdk: (connectionId, fn) => this.limiter.run(connectionId, fn),
    });
  }

  async bundle(connectionId: ConnectionId, bucket?: string): Promise<S3ClientBundle> {
    const normalizedConnectionId = normalizeAdapterConnectionId(connectionId);
    const normalizedBucket =
      bucket === undefined ? undefined : normalizeAdapterRequiredString(bucket, "Bucket");
    const connection = this.configStore.findConnection(normalizedConnectionId);
    if (!connection) {
      throw new Error("Connection not found.");
    }
    const secret = await this.secretStore.loadSecret(connection);
    return createS3ClientBundle({
      connection,
      secret,
      bucket: normalizedBucket,
    });
  }
}
