import type {
  BucketSummary,
  ConnectionId,
  ConnectionMetadata,
  ValidationResult,
} from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";
import type { Logger } from "../logging/logger.js";
import { normalizeAdapterConnectionId } from "./s3AdapterIdentityInputs.js";
import { normalizeRememberedRegionPart } from "./s3AdapterInputPrimitives.js";
import type { S3ClientBundle } from "./s3ClientFactory.js";

export interface S3AdapterConnectionStateHost {
  configStore: {
    findConnection(id: ConnectionId): ConnectionMetadata | undefined;
    patchConnection(connection: ConnectionMetadata): Promise<void>;
  };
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
  try {
    normalizedConnectionId = normalizeAdapterConnectionId(connectionId);
    const bundle = await host.bundle(normalizedConnectionId);
    const buckets = await host.listBuckets(normalizedConnectionId);
    const result: ValidationResult = {
      ok: true,
      checkedAt: new Date().toISOString(),
      message: `Connected. ${buckets.length} bucket(s) visible or pinned.`,
      buckets,
    };
    await markConnectionValidation(host, bundle.connection, result);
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
    const connection = normalizedConnectionId
      ? host.configStore.findConnection(normalizedConnectionId)
      : undefined;
    if (connection) {
      await markConnectionValidation(host, connection, {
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
  const normalizedBucket = normalizeRememberedRegionPart(bucket, "Bucket");
  const normalizedRegion = normalizeRememberedRegionPart(region, "Region");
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
  await markConnectionValidation(host, connection, {
    ok: true,
    checkedAt: new Date().toISOString(),
    message,
  });
}

async function markConnectionValidation(
  host: S3AdapterConnectionStateHost,
  connection: ConnectionMetadata,
  result: ValidationResult,
): Promise<void> {
  await host.configStore.patchConnection({
    ...connection,
    status: result.ok ? "verified" : "error",
    lastValidation: result,
    updatedAt: new Date().toISOString(),
  });
}
