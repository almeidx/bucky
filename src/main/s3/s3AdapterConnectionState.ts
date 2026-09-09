import type {
  BucketSummary,
  ConnectionId,
  ConnectionMetadata,
  ValidationResult,
} from "../../shared/types.js";
import type { ConfigStore } from "../config/configStore.js";
import { normalizeError } from "../errors/errors.js";
import { normalizeRequiredString } from "../normalization.js";
import type { Logger } from "../logging/logger.js";
import { normalizeAdapterConnectionId } from "./s3AdapterIdentityInputs.js";
import type { S3ClientBundle } from "./s3ClientFactory.js";

export interface S3AdapterConnectionStateHost {
  configStore: Pick<
    ConfigStore,
    "findConnection" | "patchConnection" | "patchConnectionValidation"
  >;
  logger: Pick<Logger, "addDiagnostic">;
  bundle(connectionId: ConnectionId): Promise<S3ClientBundle>;
  listBuckets(connectionId: ConnectionId): Promise<BucketSummary[]>;
}

export async function testConnectionOperation(
  host: S3AdapterConnectionStateHost,
  connectionId: ConnectionId,
): Promise<ValidationResult> {
  const started = performance.now();
  let normalizedConnectionId: ConnectionId | undefined;
  let connection: ConnectionMetadata | undefined;
  try {
    normalizedConnectionId = normalizeAdapterConnectionId(connectionId);
    // Capture before bundle creation: loading credentials can also fail or replace the record.
    connection = host.configStore.findConnection(normalizedConnectionId);
    if (!connection) {
      throw new Error("Connection not found.");
    }
    const bundle = await host.bundle(normalizedConnectionId);
    const buckets = await host.listBuckets(normalizedConnectionId);
    const result: ValidationResult = {
      ok: true,
      checkedAt: new Date().toISOString(),
      message: `Connected. ${buckets.length} bucket(s) visible or pinned.`,
      buckets,
    };
    await host.configStore.patchConnectionValidation(connection, result);
    host.logger.addDiagnostic({
      connectionId: normalizedConnectionId,
      operation: "test-connection",
      endpoint: bundle.connection.endpoint,
      region: bundle.connection.region,
      durationMs: Math.round(performance.now() - started),
      message: result.message,
    });
    return result;
  } catch (error) {
    const normalized = normalizeError(error, "test connection");
    if (connection) {
      await host.configStore.patchConnectionValidation(connection, {
        ok: false,
        checkedAt: new Date().toISOString(),
        message: normalized.message,
        error: normalized,
      });
    }
    host.logger.addDiagnostic({
      connectionId: normalizedConnectionId,
      operation: "test-connection",
      endpoint: connection?.endpoint,
      region: connection?.region,
      durationMs: Math.round(performance.now() - started),
      httpStatus: normalized.httpStatus,
      providerRequestId: normalized.providerRequestId,
      retryCount: normalized.retryCount,
      message: normalized.message,
      raw: normalized.redactedDetail,
    });
    return {
      ok: false,
      checkedAt: new Date().toISOString(),
      message: normalized.message,
      error: normalized,
    };
  }
}

export async function rememberBucketRegionOperation(
  host: S3AdapterConnectionStateHost,
  connectionId: ConnectionId,
  bucket: unknown,
  region: unknown,
): Promise<ConnectionMetadata> {
  const normalizedConnectionId = normalizeAdapterConnectionId(connectionId);
  const normalizedBucket = normalizeRequiredString(bucket, "Bucket");
  const normalizedRegion = normalizeRequiredString(region, "Region");
  const connection = host.configStore.findConnection(normalizedConnectionId);
  if (!connection) {
    throw new Error("Connection not found.");
  }
  const next: ConnectionMetadata = {
    ...connection,
    bucketRegions: {
      ...connection.bucketRegions,
      [normalizedBucket]: normalizedRegion,
    },
    updatedAt: new Date().toISOString(),
  };
  await host.configStore.patchConnection(next);
  return structuredClone(next);
}

export async function markSuccessfulOperation(
  host: S3AdapterConnectionStateHost,
  connection: ConnectionMetadata,
  message: string,
): Promise<void> {
  if (connection.status === "verified") {
    return;
  }
  await host.configStore.patchConnectionValidation(connection, {
    ok: true,
    checkedAt: new Date().toISOString(),
    message,
  });
}
