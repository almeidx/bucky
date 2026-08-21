import type { ConnectionId } from "../../shared/types.js";
import { ConnectionOperationLimiter } from "../operations/connectionOperationLimiter.js";
import type { ConfigStore } from "../config/configStore.js";
import { warnBestEffort, type Logger } from "../logging/logger.js";
import { normalizeAdapterConnectionId } from "./s3AdapterIdentityInputs.js";
import { normalizeRequiredString } from "../normalization.js";
import { normalizeMultipartCopyThresholdBytes } from "./s3AdapterInputPrimitives.js";
import { createS3ClientBundle, type S3ClientBundle } from "./s3ClientFactory.js";
import { S3AdapterRuntimeHosts } from "./s3AdapterRuntimeHosts.js";
import type { SecretStore } from "../security/secretStore.js";

export type { S3AdapterFacadeBoundary } from "./s3AdapterRuntimeHosts.js";

export interface S3AdapterRuntimeOptions {
  multipartCopyThresholdBytes?: number;
}

type S3ClientCacheEntry = Pick<S3ClientBundle, "client" | "secret"> & {
  fingerprint: string;
};

export class S3AdapterRuntime {
  readonly hosts: S3AdapterRuntimeHosts;

  private readonly clientCache = new Map<string, Promise<S3ClientCacheEntry>>();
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
      bucket === undefined ? undefined : normalizeRequiredString(bucket, "Bucket");
    const connection = this.configStore.findConnection(normalizedConnectionId);
    if (!connection) {
      throw new Error("Connection not found.");
    }
    const effectiveRegion =
      normalizedBucket && connection.bucketRegions[normalizedBucket]
        ? connection.bucketRegions[normalizedBucket]
        : connection.region;
    const cacheKey = `${normalizedConnectionId}\u0000${effectiveRegion}`;
    const fingerprint = JSON.stringify([
      connection.endpoint,
      connection.addressing,
      connection.skipTlsVerify,
      connection.customCaBundlePath,
    ]);

    while (true) {
      const cachedPromise = this.clientCache.get(cacheKey);
      if (cachedPromise) {
        let cached: S3ClientCacheEntry;
        try {
          cached = await cachedPromise;
        } catch (error) {
          if (this.clientCache.get(cacheKey) === cachedPromise) {
            this.clientCache.delete(cacheKey);
          }
          throw error;
        }
        if (this.clientCache.get(cacheKey) !== cachedPromise) {
          continue;
        }
        if (cached.fingerprint === fingerprint) {
          return { client: cached.client, connection, secret: cached.secret };
        }
        this.clientCache.delete(cacheKey);
        this.destroyClientBestEffort(cached.client);
      }

      const pending = this.createClientCacheEntry(connection, normalizedBucket, fingerprint);
      this.clientCache.set(cacheKey, pending);
      try {
        const created = await pending;
        if (this.clientCache.get(cacheKey) !== pending) {
          continue;
        }
        return { client: created.client, connection, secret: created.secret };
      } catch (error) {
        if (this.clientCache.get(cacheKey) === pending) {
          this.clientCache.delete(cacheKey);
        }
        throw error;
      }
    }
  }

  invalidate(connectionId?: ConnectionId): void {
    const prefix =
      connectionId === undefined
        ? undefined
        : `${normalizeAdapterConnectionId(connectionId)}\u0000`;
    for (const [key, entry] of this.clientCache) {
      if (prefix !== undefined && !key.startsWith(prefix)) {
        continue;
      }
      this.clientCache.delete(key);
      void entry.then(
        ({ client }) => this.destroyClientBestEffort(client),
        () => undefined,
      );
    }
  }

  private destroyClientBestEffort(client: S3ClientBundle["client"]): void {
    try {
      client.destroy();
    } catch (error) {
      warnBestEffort(this.logger, "Failed to destroy cached S3 client", error);
    }
  }

  private async createClientCacheEntry(
    connection: S3ClientBundle["connection"],
    bucket: string | undefined,
    fingerprint: string,
  ): Promise<S3ClientCacheEntry> {
    const secret = await this.secretStore.loadSecret(connection);
    const { client } = await createS3ClientBundle({ connection, secret, bucket });
    return { client, fingerprint, secret };
  }
}
