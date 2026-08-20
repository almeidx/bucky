import { DeleteBucketCommand, HeadBucketCommand } from "@aws-sdk/client-s3";
import type { ConnectionId, DiagnosticEntry } from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";
import { normalizeAdapterBucketIdentity } from "./s3AdapterIdentityInputs.js";
import type { S3ClientBundle } from "./s3ClientFactory.js";

export interface S3BucketOperationsHost {
  bundle(connectionId: ConnectionId, bucket?: string): Promise<S3ClientBundle>;
  runSdk<T>(connectionId: ConnectionId, fn: () => Promise<T>): Promise<T>;
  addDiagnostic(entry: Omit<DiagnosticEntry, "id" | "at">): void;
}

export async function headBucketOperation(
  host: S3BucketOperationsHost,
  connectionId: ConnectionId,
  bucket: string,
): Promise<void> {
  const identity = normalizeAdapterBucketIdentity({ connectionId, bucket });
  const { client } = await host.bundle(identity.connectionId, identity.bucket);
  await host.runSdk(identity.connectionId, () =>
    client.send(new HeadBucketCommand({ Bucket: identity.bucket })),
  );
}

export async function deleteBucketOperation(
  host: S3BucketOperationsHost,
  connectionId: ConnectionId,
  bucket: string,
): Promise<void> {
  const identity = normalizeAdapterBucketIdentity({ connectionId, bucket });
  const { client, connection } = await host.bundle(identity.connectionId, identity.bucket);
  try {
    await host.runSdk(identity.connectionId, () =>
      client.send(new DeleteBucketCommand({ Bucket: identity.bucket })),
    );
    host.addDiagnostic({
      connectionId: identity.connectionId,
      bucket: identity.bucket,
      operation: "delete-bucket",
      endpoint: connection.endpoint,
      region: connection.region,
      message: `Deleted bucket ${identity.bucket}.`,
    });
  } catch (error) {
    const normalized = normalizeError(error, "delete bucket");
    host.addDiagnostic({
      connectionId: identity.connectionId,
      bucket: identity.bucket,
      operation: "delete-bucket",
      endpoint: connection.endpoint,
      region: connection.region,
      httpStatus: normalized.httpStatus,
      providerRequestId: normalized.providerRequestId,
      retryCount: normalized.retryCount,
      message: normalized.message,
      raw: normalized.redactedDetail,
    });
    throw normalized;
  }
}
