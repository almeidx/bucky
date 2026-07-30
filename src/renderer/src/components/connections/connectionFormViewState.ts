import type { ConnectionMetadata } from "../../../../shared/types.js";
import { connectionHasStoredSecret, isHttpEndpoint } from "./connectionHelpers.js";
import type { ConnectionFormValues } from "./connectionFormTypes.js";

export interface ConnectionFormViewState {
  missingCredentialPair: boolean;
  requiresCredentialPair: boolean;
  requiresHttpWarning: boolean;
  requiresTlsWarning: boolean;
  requiresPlaintextConsent: boolean;
}

export interface ConnectionFormSecurityOptions {
  forcePlaintextConsent?: boolean;
  keyringAvailable?: boolean;
}

export function connectionFormViewState(
  values: ConnectionFormValues,
  connection?: ConnectionMetadata,
  { forcePlaintextConsent = false, keyringAvailable }: ConnectionFormSecurityOptions = {},
): ConnectionFormViewState {
  const replacingCredentials = hasCredentialFieldValue(values);
  const requiresCredentialPair = !connection || replacingCredentials;
  const missingCredentialPair =
    Boolean(connection) && replacingCredentials && !(values.accessKeyId && values.secretAccessKey);
  const requiresHttpWarning =
    isHttpEndpoint(values.endpoint) &&
    Boolean(
      values.accessKeyId ||
      values.secretAccessKey ||
      values.sessionToken ||
      connectionHasStoredSecret(connection),
    );
  const requiresTlsWarning =
    values.skipTlsVerify &&
    Boolean(
      values.accessKeyId ||
      values.secretAccessKey ||
      values.sessionToken ||
      connectionHasStoredSecret(connection),
    );
  const requiresPlaintextConsent =
    (!connection || replacingCredentials) && (keyringAvailable === false || forcePlaintextConsent);

  return {
    missingCredentialPair,
    requiresCredentialPair,
    requiresHttpWarning,
    requiresTlsWarning,
    requiresPlaintextConsent,
  };
}

function hasCredentialFieldValue(values: ConnectionFormValues): boolean {
  return Boolean(
    values.accessKeyId || values.secretAccessKey || values.sessionToken || values.sessionExpiresAt,
  );
}
