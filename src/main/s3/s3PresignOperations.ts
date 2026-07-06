import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { clampPresignExpiry, contentDispositionForFilename } from "../../shared/model.js";
import type { ConnectionId, PresignRequest, PresignResult } from "../../shared/types.js";
import { normalizeAdapterPresignRequest } from "./s3AdapterInputs.js";
import type { S3ClientBundle } from "./s3ClientFactory.js";

export interface S3PresignHost {
  bundle(connectionId: ConnectionId, bucket?: string): Promise<S3ClientBundle>;
}

export async function presignOperation(
  host: S3PresignHost,
  request: PresignRequest,
): Promise<PresignResult> {
  const normalized = normalizeAdapterPresignRequest(request);
  const { client, secret } = await host.bundle(normalized.connectionId, normalized.bucket);
  const { expiresInSeconds, warnings } = clampPresignExpiry(
    normalized,
    secret.sessionExpiresAt,
    Boolean(secret.sessionToken),
  );
  const command = new GetObjectCommand({
    Bucket: normalized.bucket,
    Key: normalized.key,
    ResponseContentDisposition: contentDispositionForFilename(normalized.filename),
  });
  return {
    url: await getSignedUrl(client, command, { expiresIn: expiresInSeconds }),
    expiresInSeconds,
    warnings,
  };
}
