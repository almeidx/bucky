import { maskAccessKey } from "../shared/modelPathHelpers.js";
import { CUSTOM_PROVIDER_TEMPLATE, PROVIDER_TEMPLATES } from "../shared/providerTemplates.js";
import type {
  AddressingMode,
  ConnectionId,
  CreateConnectionInput,
  ProviderTemplateId,
  RendererConnectionMetadata,
  SecretPayload,
  UpdateConnectionInput,
} from "../shared/types.js";
import { e2eTimestamp } from "./e2eMockFixtureConstants.js";

export function buildCreatedConnection(
  input: CreateConnectionInput,
  sequence: number,
): RendererConnectionMetadata {
  return {
    id: `conn_e2e_${sequence}` as ConnectionId,
    displayName: normalizeString(input.displayName, "Untitled connection"),
    provider: normalizeProvider(input.provider),
    endpoint: normalizeString(input.endpoint, ""),
    region: normalizeString(input.region, "us-east-1"),
    addressing: normalizeAddressing(input.addressing),
    maskedAccessKeyId: maskAccessKey(accessKeyIdFromSecret(input.secret)),
    customCaBundlePath: normalizeOptionalString(input.customCaBundlePath),
    skipTlsVerify: normalizeBoolean(input.skipTlsVerify),
    acceptedHttpWarning: normalizeBoolean(input.acceptedHttpWarning),
    acceptedTlsWarning: normalizeBoolean(input.acceptedTlsWarning),
    pinnedBuckets: normalizeStringList(input.pinnedBuckets),
    bucketRegions: {},
    status: "unverified",
    secretStorage: "safe-storage",
    createdAt: e2eTimestamp,
    updatedAt: e2eTimestamp,
  };
}

export function buildUpdatedConnection(
  existing: RendererConnectionMetadata,
  input: UpdateConnectionInput,
): RendererConnectionMetadata {
  const updated: RendererConnectionMetadata = {
    ...existing,
    updatedAt: e2eTimestamp,
  };
  if (input.displayName !== undefined) {
    updated.displayName = normalizeString(input.displayName, "Untitled connection");
  }
  if (input.provider !== undefined) {
    updated.provider = normalizeProvider(input.provider);
  }
  if (input.endpoint !== undefined) {
    updated.endpoint = normalizeString(input.endpoint, "");
  }
  if (input.region !== undefined) {
    updated.region = normalizeString(input.region, "us-east-1");
  }
  if (input.addressing !== undefined) {
    updated.addressing = normalizeAddressing(input.addressing);
  }
  if (Object.hasOwn(input, "customCaBundlePath")) {
    updated.customCaBundlePath = normalizeOptionalString(input.customCaBundlePath);
  }
  if (input.skipTlsVerify !== undefined) {
    updated.skipTlsVerify = normalizeBoolean(input.skipTlsVerify);
  }
  if (input.acceptedHttpWarning !== undefined) {
    updated.acceptedHttpWarning = normalizeBoolean(input.acceptedHttpWarning);
  }
  if (input.acceptedTlsWarning !== undefined) {
    updated.acceptedTlsWarning = normalizeBoolean(input.acceptedTlsWarning);
  }
  if (input.pinnedBuckets !== undefined) {
    updated.pinnedBuckets = normalizeStringList(input.pinnedBuckets);
  }
  if (input.secret) {
    updated.maskedAccessKeyId = maskAccessKey(accessKeyIdFromSecret(input.secret));
  }
  return updated;
}

function normalizeString(value: unknown, fallback: string): string {
  if (typeof value !== "string") {
    return fallback;
  }
  const trimmed = value.trim();
  return trimmed || fallback;
}

function normalizeOptionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

function normalizeBoolean(value: unknown): boolean {
  return value === true;
}

function normalizeAddressing(value: unknown): AddressingMode {
  return value === "virtual" ? "virtual" : "path";
}

function normalizeProvider(value: unknown): ProviderTemplateId {
  return typeof value === "string" && PROVIDER_TEMPLATES.some((template) => template.id === value)
    ? (value as ProviderTemplateId)
    : CUSTOM_PROVIDER_TEMPLATE.id;
}

function normalizeStringList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const seen = new Set<string>();
  const items: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") {
      continue;
    }
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) {
      continue;
    }
    seen.add(trimmed);
    items.push(trimmed);
  }
  return items;
}

function accessKeyIdFromSecret(secret: SecretPayload | undefined): string {
  return normalizeString(secret?.accessKeyId, "");
}
