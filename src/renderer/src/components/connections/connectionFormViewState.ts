import type { ConnectionMetadata } from "../../../../shared/types.js";
import { connectionHasStoredSecret, isHttpEndpoint } from "./connectionHelpers.js";
import type { ConnectionFormValues } from "./connectionFormTypes.js";

export interface ConnectionFormViewState {
  missingCredentialPair: boolean;
  requiresCredentialPair: boolean;
  requiresHttpWarning: boolean;
}

export function connectionFormViewState(
  values: ConnectionFormValues,
  connection?: ConnectionMetadata,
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

  return {
    missingCredentialPair,
    requiresCredentialPair,
    requiresHttpWarning,
  };
}

function hasCredentialFieldValue(values: ConnectionFormValues): boolean {
  return Boolean(
    values.accessKeyId || values.secretAccessKey || values.sessionToken || values.sessionExpiresAt,
  );
}
