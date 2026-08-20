import { maskAccessKey } from "../../shared/modelPathHelpers.js";
import type {
  ConnectionId,
  ConnectionMetadata,
  CreateConnectionInput,
  UpdateConnectionInput,
} from "../../shared/types.js";
import {
  normalizeAddressing,
  normalizeProvider,
} from "./configStoreConnectionFieldNormalization.js";
import {
  normalizeBoolean,
  normalizeOptionalString,
  normalizeString,
  normalizeStringList,
} from "./configStoreNormalizationPrimitives.js";

export function buildCreatedConnection(
  input: CreateConnectionInput,
  at: string,
): ConnectionMetadata {
  return {
    id: crypto.randomUUID() as ConnectionId,
    displayName: normalizeString(input.displayName, "Untitled connection"),
    provider: normalizeProvider(input.provider),
    endpoint: normalizeString(input.endpoint, ""),
    region: normalizeString(input.region, "us-east-1"),
    addressing: normalizeAddressing(input.addressing),
    maskedAccessKeyId: maskAccessKey(normalizeString(input.secret.accessKeyId, "")),
    customCaBundlePath: normalizeOptionalString(input.customCaBundlePath),
    skipTlsVerify: normalizeBoolean(input.skipTlsVerify),
    acceptedHttpWarning: normalizeBoolean(input.acceptedHttpWarning),
    acceptedTlsWarning: normalizeBoolean(input.acceptedTlsWarning),
    pinnedBuckets: normalizeStringList(input.pinnedBuckets),
    bucketRegions: {},
    status: "unverified",
    secretStorage: "safe-storage",
    createdAt: at,
    updatedAt: at,
  };
}

export function buildUpdatedConnection(
  existing: ConnectionMetadata,
  input: UpdateConnectionInput,
  at: string,
): ConnectionMetadata {
  return {
    ...existing,
    ...cleanConnectionUpdate(input),
    maskedAccessKeyId: input.secret
      ? maskAccessKey(normalizeString(input.secret.accessKeyId, ""))
      : existing.maskedAccessKeyId,
    updatedAt: at,
  };
}

function cleanConnectionUpdate(input: UpdateConnectionInput): Partial<ConnectionMetadata> {
  const result: Partial<ConnectionMetadata> = {};
  if (input.displayName !== undefined) {
    result.displayName = normalizeString(input.displayName, "Untitled connection");
  }
  if (input.provider !== undefined) {
    result.provider = normalizeProvider(input.provider);
  }
  if (input.endpoint !== undefined) {
    result.endpoint = normalizeString(input.endpoint, "");
  }
  if (input.region !== undefined) {
    result.region = normalizeString(input.region, "us-east-1");
  }
  if (input.addressing !== undefined) {
    result.addressing = normalizeAddressing(input.addressing);
  }
  if (Object.hasOwn(input, "customCaBundlePath")) {
    result.customCaBundlePath = normalizeOptionalString(input.customCaBundlePath);
  }
  if (input.skipTlsVerify !== undefined) {
    result.skipTlsVerify = normalizeBoolean(input.skipTlsVerify);
  }
  if (input.acceptedHttpWarning !== undefined) {
    result.acceptedHttpWarning = normalizeBoolean(input.acceptedHttpWarning);
  }
  if (input.acceptedTlsWarning !== undefined) {
    result.acceptedTlsWarning = normalizeBoolean(input.acceptedTlsWarning);
  }
  if (input.pinnedBuckets !== undefined) {
    result.pinnedBuckets = normalizeStringList(input.pinnedBuckets);
  }
  return result;
}
