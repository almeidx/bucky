import type {
  ConnectionId,
  CreateConnectionInput,
  UpdateConnectionInput,
} from "../../shared/types.js";
import {
  normalizeAddressingMode,
  normalizeConnectionMetadataString,
  normalizeOptionalConnectionMetadataString,
  normalizePinnedBuckets,
  normalizeProviderTemplateId,
} from "./ipcConnectionFieldInputs.js";
export { normalizeSecretPayload } from "../security/secretPayloadNormalization.js";
import { normalizeSecretPayload } from "../security/secretPayloadNormalization.js";

const INVALID_CONNECTION_INPUT_ERROR = "Connection input must be an object.";
const INVALID_CONNECTION_ID_ERROR = "Connection update requires a string connection id.";
const INVALID_SECRET_ERROR =
  "Connection credentials require string access key ID and secret access key.";

export function normalizeCreateConnectionInput(input: unknown): CreateConnectionInput {
  if (!isRecord(input)) {
    throw new Error(INVALID_CONNECTION_INPUT_ERROR);
  }
  const secret = normalizeSecretPayload(input.secret);
  if (!secret) {
    throw new Error(INVALID_SECRET_ERROR);
  }
  return {
    displayName: normalizeConnectionMetadataString(input.displayName, "Connection display name"),
    provider: normalizeProviderTemplateId(input.provider),
    endpoint: normalizeConnectionMetadataString(input.endpoint, "Connection endpoint"),
    region: normalizeConnectionMetadataString(input.region, "Connection region"),
    addressing: normalizeAddressingMode(input.addressing),
    customCaBundlePath: normalizeOptionalConnectionMetadataString(
      input.customCaBundlePath,
      "Custom CA bundle path",
    ),
    skipTlsVerify: input.skipTlsVerify === true,
    acceptedHttpWarning: input.acceptedHttpWarning === true,
    acceptedTlsWarning: input.acceptedTlsWarning === true,
    acceptPlaintextStorage: input.acceptPlaintextStorage === true,
    pinnedBuckets: normalizePinnedBuckets(input.pinnedBuckets),
    secret,
  };
}

export function normalizeUpdateConnectionInput(input: unknown): UpdateConnectionInput {
  if (!isRecord(input)) {
    throw new Error(INVALID_CONNECTION_INPUT_ERROR);
  }
  if (typeof input.id !== "string" || !input.id.trim()) {
    throw new Error(INVALID_CONNECTION_ID_ERROR);
  }
  const normalized: UpdateConnectionInput = {
    id: input.id.trim() as ConnectionId,
  };
  if (input.displayName !== undefined) {
    normalized.displayName = normalizeConnectionMetadataString(
      input.displayName,
      "Connection display name",
    );
  }
  if (input.provider !== undefined) {
    normalized.provider = normalizeProviderTemplateId(input.provider);
  }
  if (input.endpoint !== undefined) {
    normalized.endpoint = normalizeConnectionMetadataString(input.endpoint, "Connection endpoint");
  }
  if (input.region !== undefined) {
    normalized.region = normalizeConnectionMetadataString(input.region, "Connection region");
  }
  if (input.addressing !== undefined) {
    normalized.addressing = normalizeAddressingMode(input.addressing);
  }
  if (Object.hasOwn(input, "customCaBundlePath")) {
    normalized.customCaBundlePath = normalizeOptionalConnectionMetadataString(
      input.customCaBundlePath,
      "Custom CA bundle path",
    );
  }
  if (input.skipTlsVerify !== undefined) {
    normalized.skipTlsVerify = input.skipTlsVerify === true;
  }
  if (input.acceptedHttpWarning !== undefined) {
    normalized.acceptedHttpWarning = input.acceptedHttpWarning === true;
  }
  if (input.acceptedTlsWarning !== undefined) {
    normalized.acceptedTlsWarning = input.acceptedTlsWarning === true;
  }
  if (input.acceptPlaintextStorage !== undefined) {
    normalized.acceptPlaintextStorage = input.acceptPlaintextStorage === true;
  }
  if (input.pinnedBuckets !== undefined) {
    normalized.pinnedBuckets = normalizePinnedBuckets(input.pinnedBuckets);
  }
  if (input.secret !== undefined) {
    const secret = normalizeSecretPayload(input.secret);
    if (!secret) {
      throw new Error(INVALID_SECRET_ERROR);
    }
    normalized.secret = secret;
  }
  return normalized;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
