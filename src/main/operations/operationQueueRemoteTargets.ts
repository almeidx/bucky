import type { ConnectionId, UploadRequest } from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

export type RemoteUploadTargetResolution =
  | { status: "upload" }
  | { status: "skip"; message: string }
  | { status: "cancel"; message: string };

export async function resolveRemoteUploadTarget(
  adapter: Pick<S3Adapter, "headObject">,
  request: UploadRequest,
  key: string,
  signal: AbortSignal,
): Promise<RemoteUploadTargetResolution> {
  if (request.conflictPolicy === "overwrite") {
    return { status: "upload" };
  }
  if (!(await remoteObjectExists(adapter, request.connectionId, request.bucket, key, signal))) {
    return { status: "upload" };
  }
  if (request.conflictPolicy === "skip") {
    return { status: "skip", message: "Skipped existing remote object." };
  }
  return { status: "cancel", message: "Canceled because the remote object already exists." };
}

export async function remoteObjectExists(
  adapter: Pick<S3Adapter, "headObject">,
  connectionId: ConnectionId,
  bucket: string,
  key: string,
  signal: AbortSignal,
): Promise<boolean> {
  try {
    await adapter.headObject(connectionId, bucket, key, false, { abortSignal: signal });
    return true;
  } catch (error) {
    const normalized = normalizeError(error, "head destination object");
    if (normalized.category === "not-found") {
      return false;
    }
    throw error;
  }
}
