import type { SecretPayload } from "../../shared/types.js";

export function normalizeSecretPayload(value: unknown): SecretPayload | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const accessKeyId = normalizeCredentialString(value.accessKeyId);
  const secretAccessKey = normalizeCredentialString(value.secretAccessKey);
  if (!accessKeyId || !secretAccessKey) {
    return undefined;
  }
  const sessionToken = normalizeCredentialString(value.sessionToken);
  const sessionExpiresAt = normalizeCredentialTimestamp(value.sessionExpiresAt);
  return {
    accessKeyId,
    secretAccessKey,
    ...(sessionToken ? { sessionToken } : {}),
    ...(sessionExpiresAt ? { sessionExpiresAt } : {}),
  };
}

export function normalizeCredentialTimestamp(value: unknown): string | undefined {
  const normalized = normalizeCredentialString(value);
  if (!normalized) {
    return undefined;
  }
  const timestamp = Date.parse(normalized);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : undefined;
}

function normalizeCredentialString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
