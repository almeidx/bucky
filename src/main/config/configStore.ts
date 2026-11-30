import { randomUUID } from "node:crypto";
import { rename } from "node:fs/promises";
import { parse, stringify } from "smol-toml";
import { CONFIG_SCHEMA_VERSION, DEFAULT_ROW_SOFT_CEILING } from "../../shared/constants.js";
import { isRecord } from "../../shared/guards.js";
import { nowIso } from "../../shared/modelDefaults.js";
import { maskAccessKey } from "../../shared/modelPathHelpers.js";
import { CUSTOM_PROVIDER_TEMPLATE, PROVIDER_TEMPLATES } from "../../shared/providerTemplates.js";
import type {
	AddressingMode,
	AppConfig,
	ConnectionId,
	ConnectionMetadata,
	CreateConnectionInput,
	ProviderTemplateId,
	UpdateConnectionInput,
	ValidationResult,
} from "../../shared/types.js";
import type { AppPaths } from "../app/paths.js";
import { normalizeRestoredError } from "../errors/normalizedErrorRestore.js";
import { warnBestEffort, type WarningLogger } from "../logging/logger.js";
import { normalizeOptionalTimestamp, normalizeOptionalTrimmedString } from "../normalization.js";
import { redact } from "../security/redaction.js";
import { normalizeSafeStorageCiphertext } from "../security/safeStorageCiphertext.js";
import { normalizeStoredPlaintextSecret } from "../security/secretPayloadNormalization.js";
import { isMissingFileError } from "../storage/fsErrors.js";
import { isSupportedSchemaVersion, PrivateFile } from "../storage/privateFile.js";

export function defaultConfig(): AppConfig {
	return {
		schemaVersion: CONFIG_SCHEMA_VERSION,
		rowSoftCeiling: DEFAULT_ROW_SOFT_CEILING,
		alwaysAskDownloadDirectory: false,
		verboseLogging: false,
		connections: [],
	};
}

export class ConfigStore {
	// A connection record is replaced, never mutated, so its identity is its in-memory revision.
	private config: AppConfig = defaultConfig();
	private readonly file: PrivateFile;
	private corruptBackupPending = false;

	constructor(
		paths: AppPaths,
		private readonly logger: WarningLogger = { warn: () => undefined },
	) {
		this.file = new PrivateFile(paths.configFile);
	}

	get snapshot(): AppConfig {
		return structuredClone(this.config);
	}

	async load(): Promise<AppConfig> {
		try {
			this.config = normalizeConfig(parse(await this.file.read()) as Partial<AppConfig>);
			await this.file.repairMode();
		} catch (error) {
			this.config = defaultConfig();
			if (isMissingFileError(error)) {
				await this.save();
			} else {
				this.corruptBackupPending = !(await this.moveCorruptConfigAside(error));
			}
		}
		return this.snapshot;
	}

	async save(): Promise<void> {
		const payload = stringify(this.config);
		await this.file.serialize(async () => {
			if (this.corruptBackupPending) {
				this.corruptBackupPending = !(await this.moveCorruptConfigAside(
					new Error("Retrying deferred corrupt-config backup before overwrite"),
				));
			}
			await this.file.replace(payload);
		});
	}

	private async moveCorruptConfigAside(error: unknown): Promise<boolean> {
		const backupPath = `${this.file.path}.corrupt-${Date.now()}-${randomUUID()}`;
		try {
			await rename(this.file.path, backupPath);
			warnBestEffort(this.logger, "Config file was unreadable and has been preserved for recovery", {
				error,
				backupPath,
			});
			return true;
		} catch (renameError) {
			warnBestEffort(this.logger, "Config file was unreadable and could not be preserved", {
				error,
				renameError,
			});
			return false;
		}
	}

	async upsertConnection(input: CreateConnectionInput | UpdateConnectionInput): Promise<ConnectionMetadata> {
		const at = nowIso();
		let next: ConnectionMetadata;
		if ("id" in input) {
			const index = this.config.connections.findIndex((connection) => connection.id === input.id);
			if (index === -1) {
				throw new Error("Connection not found.");
			}
			next = buildUpdatedConnection(this.config.connections[index]!, input, at);
			this.config.connections[index] = next;
		} else {
			next = buildCreatedConnection(input, at);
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

	/**
	 * Records a validation outcome unless the connection was edited, re-keyed or removed since
	 * `expected` was read. `expected` must be the record findConnection returned: a cloned
	 * snapshot or an upsert return value never matches.
	 */
	async patchConnectionValidation(expected: ConnectionMetadata, result: ValidationResult): Promise<void> {
		const index = this.config.connections.indexOf(expected);
		if (index === -1) {
			return;
		}
		this.config.connections[index] = {
			...expected,
			status: result.ok ? "verified" : "error",
			lastValidation: normalizeValidationResult(result),
			updatedAt: nowIso(),
		};
		await this.save();
	}

	/** Returns the store-owned record. Callers must not mutate it. */
	findConnection(id: ConnectionId): ConnectionMetadata | undefined {
		return this.config.connections.find((connection) => connection.id === id);
	}

	async setDefaultDownloadDirectory(directory: unknown, alwaysAsk: unknown): Promise<void> {
		this.config.defaultDownloadDirectory = normalizeOptionalUntrimmedString(directory);
		this.config.alwaysAskDownloadDirectory = alwaysAsk === true;
		await this.save();
	}

	async setRowSoftCeiling(ceiling: unknown): Promise<void> {
		this.config.rowSoftCeiling = normalizePositiveInteger(ceiling, this.config.rowSoftCeiling);
		await this.save();
	}

	async setVerboseLogging(verbose: unknown): Promise<boolean> {
		this.config.verboseLogging = verbose === true;
		await this.save();
		return this.config.verboseLogging;
	}
}

function normalizeConfig(input: Partial<AppConfig>): AppConfig {
	const base = defaultConfig();
	if (!isSupportedSchemaVersion(input.schemaVersion, CONFIG_SCHEMA_VERSION)) {
		return base;
	}
	return {
		schemaVersion: CONFIG_SCHEMA_VERSION,
		rowSoftCeiling: normalizePositiveInteger(input.rowSoftCeiling, base.rowSoftCeiling),
		defaultDownloadDirectory: normalizeOptionalUntrimmedString(input.defaultDownloadDirectory),
		alwaysAskDownloadDirectory: input.alwaysAskDownloadDirectory === true,
		verboseLogging: input.verboseLogging === true,
		connections: Array.isArray(input.connections) ? normalizeRestoredConnections(input.connections) : [],
	};
}

function normalizeRestoredConnections(input: unknown[]): ConnectionMetadata[] {
	const seen = new Set<string>();
	return input.filter(isRecord).map((entry) => {
		const connection = normalizeConnection(entry as Partial<ConnectionMetadata>);
		let id = connection.id;
		while (seen.has(id)) {
			id = randomUUID() as ConnectionId;
		}
		seen.add(id);
		return id === connection.id ? connection : { ...connection, id };
	});
}

function buildCreatedConnection(input: CreateConnectionInput, at: string): ConnectionMetadata {
	return {
		id: randomUUID() as ConnectionId,
		displayName: normalizeDisplayName(input.displayName),
		provider: normalizeProvider(input.provider),
		endpoint: normalizeEndpoint(input.endpoint),
		region: normalizeRegion(input.region),
		addressing: normalizeAddressing(input.addressing),
		maskedAccessKeyId: maskAccessKey(normalizeOptionalTrimmedString(input.secret.accessKeyId) ?? ""),
		customCaBundlePath: normalizeOptionalUntrimmedString(input.customCaBundlePath),
		skipTlsVerify: input.skipTlsVerify === true,
		acceptedHttpWarning: input.acceptedHttpWarning === true,
		acceptedTlsWarning: input.acceptedTlsWarning === true,
		pinnedBuckets: normalizeStringList(input.pinnedBuckets),
		bucketRegions: {},
		status: "unverified",
		secretStorage: "safe-storage",
		createdAt: at,
		updatedAt: at,
	};
}

function buildUpdatedConnection(
	existing: ConnectionMetadata,
	input: UpdateConnectionInput,
	at: string,
): ConnectionMetadata {
	const next: ConnectionMetadata = { ...existing };
	if (input.displayName !== undefined) {
		next.displayName = normalizeDisplayName(input.displayName);
	}
	if (input.provider !== undefined) {
		next.provider = normalizeProvider(input.provider);
	}
	if (input.endpoint !== undefined) {
		next.endpoint = normalizeEndpoint(input.endpoint);
	}
	if (input.region !== undefined) {
		next.region = normalizeRegion(input.region);
	}
	if (input.addressing !== undefined) {
		next.addressing = normalizeAddressing(input.addressing);
	}
	// An explicitly passed undefined clears the bundle path; an absent key keeps it.
	if (Object.hasOwn(input, "customCaBundlePath")) {
		next.customCaBundlePath = normalizeOptionalUntrimmedString(input.customCaBundlePath);
	}
	if (input.skipTlsVerify !== undefined) {
		next.skipTlsVerify = input.skipTlsVerify === true;
	}
	if (input.acceptedHttpWarning !== undefined) {
		next.acceptedHttpWarning = input.acceptedHttpWarning === true;
	}
	if (input.acceptedTlsWarning !== undefined) {
		next.acceptedTlsWarning = input.acceptedTlsWarning === true;
	}
	if (input.pinnedBuckets !== undefined) {
		next.pinnedBuckets = normalizeStringList(input.pinnedBuckets);
	}
	if (input.secret) {
		next.maskedAccessKeyId = maskAccessKey(normalizeOptionalTrimmedString(input.secret.accessKeyId) ?? "");
	}
	next.updatedAt = at;
	return next;
}

function normalizeConnection(input: Partial<ConnectionMetadata>): ConnectionMetadata {
	const at = nowIso();
	const plaintextSecret = normalizeStoredPlaintextSecret(input.plaintextSecret);
	const safeStorageSecret = plaintextSecret ? undefined : normalizeSafeStorageCiphertext(input.safeStorageSecret);
	return {
		id: (normalizeOptionalTrimmedString(input.id) ?? randomUUID()) as ConnectionId,
		displayName: normalizeDisplayName(input.displayName),
		provider: normalizeProvider(input.provider),
		endpoint: normalizeEndpoint(input.endpoint),
		region: normalizeRegion(input.region),
		addressing: normalizeAddressing(input.addressing),
		maskedAccessKeyId: normalizeOptionalTrimmedString(input.maskedAccessKeyId) ?? "",
		customCaBundlePath: normalizeOptionalUntrimmedString(input.customCaBundlePath),
		skipTlsVerify: input.skipTlsVerify === true,
		acceptedHttpWarning: input.acceptedHttpWarning === true,
		acceptedTlsWarning: input.acceptedTlsWarning === true,
		pinnedBuckets: normalizeStringList(input.pinnedBuckets),
		bucketRegions: normalizeBucketRegions(input.bucketRegions),
		status: input.status === "verified" || input.status === "error" ? input.status : "unverified",
		lastValidation: normalizeValidationResult(input.lastValidation),
		secretStorage: plaintextSecret ? "plaintext" : safeStorageSecret ? "safe-storage" : "keyring",
		safeStorageSecret,
		plaintextSecret,
		createdAt: normalizeOptionalTimestamp(input.createdAt) ?? at,
		updatedAt: normalizeOptionalTimestamp(input.updatedAt) ?? at,
	};
}

/** Validation results reach the renderer, so every string restored from disk is redacted again. */
function normalizeValidationResult(value: unknown): ValidationResult | undefined {
	if (!isRecord(value)) {
		return undefined;
	}
	const checkedAt = normalizeOptionalTimestamp(value.checkedAt);
	const message = normalizeOptionalUntrimmedString(value.message);
	if (typeof value.ok !== "boolean" || !checkedAt || !message) {
		return undefined;
	}
	const normalized: ValidationResult = { ok: value.ok, checkedAt, message: redact(message) };
	const error = normalizeRestoredError(value.error);
	if (error) {
		normalized.error = error;
	}
	return normalized;
}

function normalizeDisplayName(value: unknown): string {
	return normalizeOptionalTrimmedString(value) ?? "Untitled connection";
}

function normalizeEndpoint(value: unknown): string {
	return normalizeOptionalTrimmedString(value) ?? "";
}

function normalizeRegion(value: unknown): string {
	return normalizeOptionalTrimmedString(value) ?? "us-east-1";
}

function normalizeProvider(value: unknown): ProviderTemplateId {
	return PROVIDER_TEMPLATES.find((template) => template.id === value)?.id ?? CUSTOM_PROVIDER_TEMPLATE.id;
}

function normalizeAddressing(value: unknown): AddressingMode {
	return value === "virtual" ? "virtual" : "path";
}

/** Blank strings become undefined; anything else is kept verbatim, surrounding whitespace included. */
function normalizeOptionalUntrimmedString(value: unknown): string | undefined {
	return typeof value === "string" && value.trim() ? value : undefined;
}

function normalizePositiveInteger(value: unknown, fallback: number): number {
	if (typeof value !== "number" && typeof value !== "string") {
		return fallback;
	}
	const parsed = Number(value);
	return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

function normalizeStringList(value: unknown): string[] {
	if (!Array.isArray(value)) {
		return [];
	}
	const items = new Set<string>();
	for (const item of value) {
		const trimmed = normalizeOptionalTrimmedString(item);
		if (trimmed) {
			items.add(trimmed);
		}
	}
	return [...items];
}

function normalizeBucketRegions(value: unknown): Record<string, string> {
	if (!isRecord(value)) {
		return {};
	}
	const regions = new Map<string, string>();
	for (const [bucket, region] of Object.entries(value)) {
		const trimmedBucket = bucket.trim();
		const trimmedRegion = normalizeOptionalTrimmedString(region);
		if (trimmedBucket && trimmedRegion && !regions.has(trimmedBucket)) {
			regions.set(trimmedBucket, trimmedRegion);
		}
	}
	return Object.fromEntries(regions);
}
