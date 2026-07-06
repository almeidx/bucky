import { nowIso } from "../../shared/model.js";
import type {
  ConnectionMetadata,
  SecretPayload,
  StoredPlaintextSecret,
} from "../../shared/types.js";
import {
  normalizeCredentialTimestamp,
  normalizeSecretPayload,
} from "./secretPayloadNormalization.js";

export function writePlaintextSecret(connection: ConnectionMetadata, secret: SecretPayload): void {
  connection.secretStorage = "plaintext";
  connection.plaintextSecret = {
    ...secret,
    disclosureAcceptedAt: nowIso(),
  };
}

export function parseKeyringSecret(raw: string): SecretPayload | undefined {
  try {
    return normalizeSecretPayload(JSON.parse(raw) as unknown);
  } catch {
    return undefined;
  }
}

export function normalizePlaintextSecret(value: unknown): SecretPayload | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const disclosure = normalizeCredentialTimestamp(
    (value as Partial<StoredPlaintextSecret>).disclosureAcceptedAt,
  );
  if (!disclosure) {
    return undefined;
  }
  return normalizeSecretPayload(value);
}
