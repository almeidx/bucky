import { chmod, readFile, rename, writeFile } from "node:fs/promises";
import { parse, stringify } from "smol-toml";
import { CONFIG_SCHEMA_VERSION } from "../shared/constants.js";
import { defaultConfig, maskAccessKey, nowIso } from "../shared/model.js";
import { CUSTOM_PROVIDER_TEMPLATE, PROVIDER_TEMPLATES } from "../shared/providers.js";
import type {
  AddressingMode,
  AppConfig,
  ConnectionId,
  ConnectionMetadata,
  ConnectionStatus,
  CreateConnectionInput,
  ErrorCategory,
  NormalizedError,
  ProviderTemplateId,
  StoredPlaintextSecret,
  UpdateConnectionInput,
  ValidationResult,
} from "../shared/types.js";
import type { AppPaths } from "./paths.js";
import { redact } from "./redaction.js";

export class ConfigStore {
  private config: AppConfig = defaultConfig();

  constructor(private readonly paths: AppPaths) {}

  get snapshot(): AppConfig {
    return structuredClone(this.config);
  }

  async load(): Promise<AppConfig> {
    try {
      const raw = await readFile(this.paths.configFile, "utf8");
      this.config = normalizeConfig(parse(raw) as Partial<AppConfig>);
      await repairFileMode(this.paths.configFile);
    } catch {
      this.config = defaultConfig();
      await this.save();
    }
    return this.snapshot;
  }

  async save(): Promise<void> {
    const tmp = `${this.paths.configFile}.tmp`;
    await writeFile(tmp, stringify(this.config), { mode: 0o600 });
    await chmod(tmp, 0o600);
    await rename(tmp, this.paths.configFile);
  }

  async upsertConnection(
    input: CreateConnectionInput | UpdateConnectionInput,
  ): Promise<ConnectionMetadata> {
    const update = "id" in input;
    const at = nowIso();
    let next: ConnectionMetadata;
    if (update) {
      const existing = this.config.connections.find((connection) => connection.id === input.id);
      if (!existing) {
        throw new Error("Connection not found.");
      }
      next = buildUpdatedConnection(existing, input as UpdateConnectionInput, at);
    } else {
      next = buildCreatedConnection(input as CreateConnectionInput, at);
    }
    const index = this.config.connections.findIndex((connection) => connection.id === next.id);
    if (index >= 0) {
      this.config.connections[index] = next;
    } else {
      this.config.connections.push(next);
    }
    await this.save();
    return structuredClone(next);
  }

  async patchConnection(connection: ConnectionMetadata): Promise<void> {
    const normalized = normalizeConnection(connection);
    const index = this.config.connections.findIndex((item) => item.id === normalized.id);
    if (index === -1) {
      this.config.connections.push(normalized);
    } else {
      this.config.connections[index] = normalized;
    }
    await this.save();
  }

  async removeConnection(id: ConnectionId): Promise<void> {
    this.config.connections = this.config.connections.filter((connection) => connection.id !== id);
    await this.save();
  }

  findConnection(id: ConnectionId): ConnectionMetadata | undefined {
    return this.config.connections.find((connection) => connection.id === id);
  }

  async setDefaultDownloadDirectory(directory: unknown, alwaysAsk: unknown): Promise<void> {
    this.config.defaultDownloadDirectory = normalizeOptionalString(directory);
    this.config.alwaysAskDownloadDirectory = normalizeBoolean(alwaysAsk);
    await this.save();
  }

  async setRowSoftCeiling(ceiling: unknown): Promise<void> {
    this.config.rowSoftCeiling = normalizePositiveInteger(ceiling, this.config.rowSoftCeiling);
    await this.save();
  }

  async setVerboseLogging(verbose: unknown): Promise<boolean> {
    const normalized = normalizeBoolean(verbose);
    this.config.verboseLogging = normalized;
    await this.save();
    return normalized;
  }
}

async function repairFileMode(path: string): Promise<void> {
  try {
    await chmod(path, 0o600);
  } catch {
    return undefined;
  }
}

function buildCreatedConnection(input: CreateConnectionInput, at: string): ConnectionMetadata {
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
    pinnedBuckets: normalizeStringList(input.pinnedBuckets),
    bucketRegions: {},
    status: "unverified",
    secretStorage: "keyring",
    createdAt: at,
    updatedAt: at,
  };
}

function buildUpdatedConnection(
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

function normalizeConfig(input: Partial<AppConfig>): AppConfig {
  const base = defaultConfig();
  if (!isSupportedSchemaVersion(input.schemaVersion)) {
    return base;
  }
  return {
    schemaVersion: CONFIG_SCHEMA_VERSION,
    rowSoftCeiling: normalizePositiveInteger(input.rowSoftCeiling, base.rowSoftCeiling),
    defaultDownloadDirectory: normalizeOptionalString(input.defaultDownloadDirectory),
    alwaysAskDownloadDirectory: normalizeBoolean(input.alwaysAskDownloadDirectory),
    verboseLogging: normalizeBoolean(input.verboseLogging),
    connections: Array.isArray(input.connections)
      ? normalizeRestoredConnections(input.connections as unknown[])
      : [],
  };
}

function isSupportedSchemaVersion(value: unknown): boolean {
  return value === undefined || value === 0 || value === CONFIG_SCHEMA_VERSION;
}

function normalizePositiveInteger(value: unknown, fallback: number): number {
  if (typeof value !== "number" && typeof value !== "string") {
    return fallback;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

function normalizeBoolean(value: unknown): boolean {
  return value === true;
}

function normalizeConnection(input: Partial<ConnectionMetadata>): ConnectionMetadata {
  const at = nowIso();
  const plaintextSecret = normalizePlaintextSecret(input.plaintextSecret);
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
    pinnedBuckets: normalizeStringList(input.pinnedBuckets),
    bucketRegions: normalizeStringRecord(input.bucketRegions),
    status: normalizeConnectionStatus(input.status),
    lastValidation: normalizeValidationResult(input.lastValidation),
    secretStorage: plaintextSecret ? "plaintext" : "keyring",
    plaintextSecret,
    createdAt: normalizeTimestamp(input.createdAt, at),
    updatedAt: normalizeTimestamp(input.updatedAt, at),
  };
}

function normalizeRestoredConnections(input: unknown[]): ConnectionMetadata[] {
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

function normalizeProvider(value: unknown): ProviderTemplateId {
  return typeof value === "string" && PROVIDER_TEMPLATES.some((template) => template.id === value)
    ? (value as ProviderTemplateId)
    : CUSTOM_PROVIDER_TEMPLATE.id;
}

function normalizeAddressing(value: unknown): AddressingMode {
  return value === "virtual" ? "virtual" : "path";
}

function normalizeConnectionStatus(value: unknown): ConnectionStatus {
  return value === "verified" || value === "error" ? value : "unverified";
}

function normalizeConnectionId(value: unknown): ConnectionId {
  return (
    typeof value === "string" && value.trim() ? value.trim() : crypto.randomUUID()
  ) as ConnectionId;
}

function normalizeTimestamp(value: unknown, fallback: string): string {
  return normalizeOptionalTimestamp(value) ?? fallback;
}

function normalizeValidationResult(value: unknown): ValidationResult | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const validation = value as Partial<ValidationResult>;
  const checkedAt = normalizeOptionalTimestamp(validation.checkedAt);
  const message = normalizeOptionalString(validation.message);
  if (typeof validation.ok !== "boolean" || !checkedAt || !message) {
    return undefined;
  }
  const normalized: ValidationResult = {
    ok: validation.ok,
    checkedAt,
    message: redact(message),
  };
  const error = normalizeRestoredError(validation.error);
  if (error) {
    normalized.error = error;
  }
  return normalized;
}

function normalizeRestoredError(value: unknown): NormalizedError | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const error = value as Partial<NormalizedError>;
  const title = normalizeRequiredRedactedString(error.title);
  const message = normalizeRequiredRedactedString(error.message);
  const hint = normalizeRequiredRedactedString(error.hint);
  if (!isErrorCategory(error.category) || !title || !message || !hint) {
    return undefined;
  }
  return {
    category: error.category,
    title,
    message,
    hint,
    redactedDetail: normalizeOptionalRedactedString(error.redactedDetail),
    httpStatus: normalizeHttpStatus(error.httpStatus),
    providerRequestId: normalizeOptionalRedactedString(error.providerRequestId),
    retryCount: normalizeRetryCount(error.retryCount),
    correctRegion: normalizeOptionalRedactedString(error.correctRegion),
  };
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

function normalizeOptionalTimestamp(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : undefined;
}

function normalizeOptionalRedactedString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? redact(value.trim()) : undefined;
}

function normalizeRequiredRedactedString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? redact(value.trim()) : undefined;
}

function normalizeStringList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const items: string[] = [];
  const seen = new Set<string>();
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

function normalizeStringRecord(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  const entries: [string, string][] = [];
  const seen = new Set<string>();
  for (const [key, entryValue] of Object.entries(value)) {
    if (typeof entryValue !== "string") {
      continue;
    }
    const trimmedKey = key.trim();
    const trimmedValue = entryValue.trim();
    if (!trimmedKey || !trimmedValue || seen.has(trimmedKey)) {
      continue;
    }
    seen.add(trimmedKey);
    entries.push([trimmedKey, trimmedValue]);
  }
  return Object.fromEntries(entries);
}

function normalizeHttpStatus(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value >= 100 && value <= 599
    ? value
    : undefined;
}

function normalizeRetryCount(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : undefined;
}

function isErrorCategory(value: unknown): value is ErrorCategory {
  return (
    value === "access-denied" ||
    value === "not-found" ||
    value === "signature" ||
    value === "credentials-unavailable" ||
    value === "session-expired" ||
    value === "region-mismatch" ||
    value === "throttling" ||
    value === "clock-skew" ||
    value === "network" ||
    value === "tls" ||
    value === "invalid-object-state" ||
    value === "precondition-failed" ||
    value === "partial-batch" ||
    value === "unknown"
  );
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
  if (input.pinnedBuckets !== undefined) {
    result.pinnedBuckets = normalizeStringList(input.pinnedBuckets);
  }
  return result;
}
