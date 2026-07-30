import type {
  ConnectionMetadata,
  CreateConnectionInput,
  SecretPayload,
  UpdateConnectionInput,
} from "../../shared/types.js";

const HTTP_WARNING_ERROR =
  "Connection requires explicit acceptance of the unencrypted HTTP warning.";
const TLS_WARNING_ERROR =
  "Connection requires explicit acceptance of the disabled TLS verification warning.";

export function assertAcceptedHttpWarningForCreate(input: CreateConnectionInput): void {
  if (
    requiresHttpCredentialWarning(input.endpoint, hasSecretMaterial(input.secret)) &&
    input.acceptedHttpWarning !== true
  ) {
    throw new Error(HTTP_WARNING_ERROR);
  }
}

export function assertAcceptedHttpWarningForUpdate(
  input: UpdateConnectionInput,
  existing: ConnectionMetadata,
): void {
  const warningRelevant =
    input.endpoint !== undefined ||
    input.secret !== undefined ||
    input.acceptedHttpWarning !== undefined;
  if (!warningRelevant) {
    return;
  }
  const endpoint = input.endpoint ?? existing.endpoint;
  const hasSecret = input.secret ? hasSecretMaterial(input.secret) : hasStoredSecret(existing);
  const acceptedHttpWarning = input.acceptedHttpWarning ?? existing.acceptedHttpWarning;
  if (requiresHttpCredentialWarning(endpoint, hasSecret) && acceptedHttpWarning !== true) {
    throw new Error(HTTP_WARNING_ERROR);
  }
}

export function assertAcceptedTlsWarningForCreate(input: CreateConnectionInput): void {
  if (
    requiresTlsCredentialWarning(input.skipTlsVerify, hasSecretMaterial(input.secret)) &&
    input.acceptedTlsWarning !== true
  ) {
    throw new Error(TLS_WARNING_ERROR);
  }
}

export function assertAcceptedTlsWarningForUpdate(
  input: UpdateConnectionInput,
  existing: ConnectionMetadata,
): void {
  const warningRelevant =
    input.skipTlsVerify !== undefined ||
    input.secret !== undefined ||
    input.acceptedTlsWarning !== undefined;
  if (!warningRelevant) {
    return;
  }
  const skipTlsVerify = input.skipTlsVerify ?? existing.skipTlsVerify;
  const hasSecret = input.secret ? hasSecretMaterial(input.secret) : hasStoredSecret(existing);
  const acceptedTlsWarning = input.acceptedTlsWarning ?? existing.acceptedTlsWarning;
  if (requiresTlsCredentialWarning(skipTlsVerify, hasSecret) && acceptedTlsWarning !== true) {
    throw new Error(TLS_WARNING_ERROR);
  }
}

export function importRequiresAcceptedHttpWarning(input: {
  acceptedHttpWarning: unknown;
  endpoint: unknown;
  hasSecret: boolean;
  requiresHttpWarning?: boolean;
}): boolean {
  const requiresWarning =
    input.requiresHttpWarning === true ||
    requiresHttpCredentialWarning(input.endpoint, input.hasSecret);
  if (requiresWarning && input.acceptedHttpWarning !== true) {
    throw new Error("Import requires explicit acceptance of the unencrypted HTTP warning.");
  }
  return requiresWarning;
}

export function requiresHttpCredentialWarning(endpoint: unknown, hasSecret: boolean): boolean {
  return (
    typeof endpoint === "string" && endpoint.trim().toLowerCase().startsWith("http://") && hasSecret
  );
}

export function requiresTlsCredentialWarning(skipTlsVerify: boolean, hasSecret: boolean): boolean {
  return skipTlsVerify && hasSecret;
}

export function hasSecretMaterial(secret: SecretPayload | undefined): boolean {
  const secretAccessKey = typeof secret?.secretAccessKey === "string" ? secret.secretAccessKey : "";
  const sessionToken = typeof secret?.sessionToken === "string" ? secret.sessionToken : "";
  return Boolean(secretAccessKey.trim() || sessionToken.trim());
}

function hasStoredSecret(connection: ConnectionMetadata): boolean {
  return Boolean(
    connection.maskedAccessKeyId.trim() ||
    (connection.plaintextSecret && hasSecretMaterial(connection.plaintextSecret)),
  );
}
