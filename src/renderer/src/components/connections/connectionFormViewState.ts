import type { ConnectionMetadata } from "../../../../shared/types.js";
import { connectionHasStoredSecret, isHttpEndpoint } from "./connectionHelpers.js";
import { connectionFormDefaultValues } from "./connectionFormInitialState.js";
import type { ConnectionFormValues } from "./connectionFormTypes.js";

export interface ConnectionFormViewState {
  missingCredentialPair: boolean;
  replacingCredentials: boolean;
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
    replacingCredentials: Boolean(connection) && replacingCredentials,
    requiresCredentialPair,
    requiresHttpWarning,
    requiresTlsWarning,
    requiresPlaintextConsent,
  };
}

export function connectionFormHasUnsavedChanges(
  values: ConnectionFormValues,
  connection: ConnectionMetadata,
): boolean {
  const defaults = connectionFormDefaultValues(connection);
  const viewState = connectionFormViewState(values, connection);
  const current = effectiveSecurityChoices(values, viewState);
  const saved = effectiveSecurityChoices(defaults, viewState);
  return (Object.keys(saved) as Array<keyof ConnectionFormValues>).some(
    (field) => current[field] !== saved[field],
  );
}

function effectiveSecurityChoices(
  values: ConnectionFormValues,
  viewState: ConnectionFormViewState,
): ConnectionFormValues {
  return {
    ...values,
    acceptedHttpWarning: viewState.requiresHttpWarning ? values.acceptedHttpWarning : false,
    acceptedTlsWarning: viewState.requiresTlsWarning ? values.acceptedTlsWarning : false,
    acceptPlaintextStorage: viewState.requiresPlaintextConsent
      ? values.acceptPlaintextStorage
      : false,
  };
}

function hasCredentialFieldValue(values: ConnectionFormValues): boolean {
  return Boolean(
    values.accessKeyId || values.secretAccessKey || values.sessionToken || values.sessionExpiresAt,
  );
}
