import type { ConnectionMetadata } from "../../../../shared/types.js";
import type { ConnectionFormValues } from "./connectionFormTypes.js";
import {
  connectionFormViewState,
  type ConnectionFormSecurityOptions,
} from "./connectionFormViewState.js";

export type ConnectionFormSubmitFieldErrors = Partial<Record<keyof ConnectionFormValues, string>>;

export interface ConnectionFormSubmitErrors {
  fields: ConnectionFormSubmitFieldErrors;
}

export function validateConnectionFormSubmit(
  values: ConnectionFormValues,
  connection?: ConnectionMetadata,
  options?: ConnectionFormSecurityOptions,
): ConnectionFormSubmitErrors | undefined {
  const fields: ConnectionFormSubmitFieldErrors = {};
  const viewState = connectionFormViewState(values, connection, options);

  requireText(fields, values, "displayName", "Display name is required.");
  requireText(fields, values, "endpoint", "Endpoint URL is required.");
  requireText(fields, values, "region", "Region is required.");

  if (viewState.requiresCredentialPair) {
    requireText(fields, values, "accessKeyId", "Access key ID is required.");
    requireText(fields, values, "secretAccessKey", "Secret access key is required.");
  }

  if (viewState.requiresHttpWarning && !values.acceptedHttpWarning) {
    fields.acceptedHttpWarning = "Accept the HTTP credential warning to save this connection.";
  }
  if (viewState.requiresTlsWarning && !values.acceptedTlsWarning) {
    fields.acceptedTlsWarning = "Accept the TLS verification warning to save this connection.";
  }
  if (viewState.requiresPlaintextConsent && !values.acceptPlaintextStorage) {
    fields.acceptPlaintextStorage = "Accept plaintext credential storage to save this connection.";
  }

  return Object.keys(fields).length > 0 ? { fields } : undefined;
}

function requireText(
  fields: ConnectionFormSubmitFieldErrors,
  values: ConnectionFormValues,
  name: keyof ConnectionFormValues,
  message: string,
): void {
  const value = values[name];
  if (typeof value === "string" && value.trim() === "") {
    fields[name] = message;
  }
}
