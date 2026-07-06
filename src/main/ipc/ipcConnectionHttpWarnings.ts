import type {
  ConnectionMetadata,
  CreateConnectionInput,
  SecretPayload,
  UpdateConnectionInput,
} from "../../shared/types.js";

const HTTP_WARNING_ERROR =
  "Connection requires explicit acceptance of the unencrypted HTTP warning.";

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
