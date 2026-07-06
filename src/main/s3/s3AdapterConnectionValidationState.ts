import type { ConnectionMetadata, ValidationResult } from "../../shared/types.js";
import type { S3AdapterConnectionStateHost } from "./s3AdapterConnectionState.js";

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

export async function markConnectionValidation(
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
