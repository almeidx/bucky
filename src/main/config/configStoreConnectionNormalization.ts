import { nowIso } from "../../shared/model.js";
import type {
  ConnectionId,
  ConnectionMetadata,
  ConnectionStatus,
  StoredPlaintextSecret,
} from "../../shared/types.js";
import {
  normalizeBoolean,
  normalizeOptionalString,
  normalizeOptionalTimestamp,
  normalizeString,
  normalizeStringList,
  normalizeStringRecord,
  normalizeTimestamp,
} from "./configStoreNormalizationPrimitives.js";
import {
  normalizeAddressing,
  normalizeProvider,
} from "./configStoreConnectionFieldNormalization.js";
import { normalizeValidationResult } from "./configStoreValidationNormalization.js";
import { normalizeSafeStorageCiphertext } from "../security/safeStorageCiphertext.js";

export { buildCreatedConnection, buildUpdatedConnection } from "./configStoreConnectionBuilders.js";

export function normalizeConnection(input: Partial<ConnectionMetadata>): ConnectionMetadata {
  const at = nowIso();
  const plaintextSecret = normalizePlaintextSecret(input.plaintextSecret);
  const safeStorageSecret = plaintextSecret
    ? undefined
    : normalizeSafeStorageCiphertext(input.safeStorageSecret);
  return {
    id: normalizeConnectionId(input.id),
    displayName: normalizeString(input.displayName, "Untitled connection"),
    provider: normalizeProvider(input.provider),
    endpoint: normalizeString(input.endpoint, ""),
    region: normalizeString(input.region, "us-east-1"),
    addressing: normalizeAddressing(input.addressing),
    maskedAccessKeyId: normalizeString(input.maskedAccessKeyId, ""),
    customCaBundlePath: normalizeOptionalString(input.customCaBundlePath),
    skipTlsVerify: normalizeBoolean(input.skipTlsVerify),
    acceptedHttpWarning: normalizeBoolean(input.acceptedHttpWarning),
    acceptedTlsWarning: normalizeBoolean(input.acceptedTlsWarning),
    pinnedBuckets: normalizeStringList(input.pinnedBuckets),
    bucketRegions: normalizeStringRecord(input.bucketRegions),
    status: normalizeConnectionStatus(input.status),
    lastValidation: normalizeValidationResult(input.lastValidation),
    secretStorage: plaintextSecret ? "plaintext" : safeStorageSecret ? "safe-storage" : "keyring",
    safeStorageSecret,
    plaintextSecret,
    createdAt: normalizeTimestamp(input.createdAt, at),
    updatedAt: normalizeTimestamp(input.updatedAt, at),
  };
}

export function normalizeRestoredConnections(input: unknown[]): ConnectionMetadata[] {
  const seen = new Set<string>();
  return input
    .filter(
      (connection): connection is Partial<ConnectionMetadata> =>
        Boolean(connection) && typeof connection === "object" && !Array.isArray(connection),
    )
    .map((connection) => {
      const normalized = normalizeConnection(connection);
      if (!seen.has(normalized.id)) {
        seen.add(normalized.id);
        return normalized;
      }
      let id = normalizeConnectionId(undefined);
      while (seen.has(id)) {
        id = normalizeConnectionId(undefined);
      }
      seen.add(id);
      return { ...normalized, id };
    });
}

function normalizeConnectionStatus(value: unknown): ConnectionStatus {
  return value === "verified" || value === "error" ? value : "unverified";
}

function normalizeConnectionId(value: unknown): ConnectionId {
  return (
    typeof value === "string" && value.trim() ? value.trim() : crypto.randomUUID()
  ) as ConnectionId;
}

function normalizePlaintextSecret(value: unknown): StoredPlaintextSecret | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const secret = value as Partial<StoredPlaintextSecret>;
  const accessKeyId = normalizeOptionalString(secret.accessKeyId);
  const secretAccessKey = normalizeOptionalString(secret.secretAccessKey);
  const disclosureAcceptedAt = normalizeOptionalTimestamp(secret.disclosureAcceptedAt);
  if (!accessKeyId || !secretAccessKey || !disclosureAcceptedAt) {
    return undefined;
  }
  const sessionToken = normalizeOptionalString(secret.sessionToken);
  const sessionExpiresAt = normalizeOptionalTimestamp(secret.sessionExpiresAt);
  return {
    accessKeyId,
    secretAccessKey,
    ...(sessionToken ? { sessionToken } : {}),
    ...(sessionExpiresAt ? { sessionExpiresAt } : {}),
    disclosureAcceptedAt,
  };
}
