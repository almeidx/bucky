import { CONNECTION_CREATION_ROLLBACK_FAILED_ERROR } from "../../shared/constants.js";
import { isRecord } from "../../shared/guards.js";
import { getProviderTemplate, PROVIDER_TEMPLATES } from "../../shared/providerTemplates.js";
import type {
	AddressingMode,
	ConnectionId,
	ConnectionMetadata,
	CreateConnectionInput,
	ProviderTemplateId,
	SecretPayload,
	UpdateConnectionInput,
} from "../../shared/types.js";
import { discoverImportCandidates, loadImportMaterial } from "../importers/importers.js";
import { normalizeRequiredString } from "../normalization.js";
import { redactText } from "../security/redaction.js";
import { normalizeSecretPayload } from "../security/secretPayloadNormalization.js";
import { broadcastSnapshot, type IpcContext, type IpcHandlers } from "./ipcContext.js";
import { normalizeConnectionId, normalizeOptionalUntrimmedString, normalizeRequiredId } from "./ipcInputPrimitives.js";

export function connectionHandlers(context: IpcContext) {
	const { configStore, secretStore, s3 } = context;

	return {
		providers: async () => PROVIDER_TEMPLATES,
		"connection:create": async (_event, input) => {
			const normalizedInput = normalizeCreateConnectionInput(input);
			assertAcceptedHttpWarningForCreate(normalizedInput);
			assertAcceptedTlsWarningForCreate(normalizedInput);
			const connection = await createConnectionWithSecret(context, normalizedInput);
			s3.invalidateClientCache(connection.id);
			return broadcastSnapshot(context);
		},
		"connection:update": async (_event, input) => {
			const normalizedInput = normalizeUpdateConnectionInput(input);
			const existingConnection = configStore.findConnection(normalizedInput.id);
			if (!existingConnection) {
				throw new Error("Connection not found.");
			}
			assertAcceptedHttpWarningForUpdate(normalizedInput, existingConnection);
			assertAcceptedTlsWarningForUpdate(normalizedInput, existingConnection);
			const connection = await configStore.upsertConnection(normalizedInput);
			if (normalizedInput.secret) {
				await secretStore.saveSecret(connection, normalizedInput.secret, {
					allowPlaintextFallback: normalizedInput.acceptPlaintextStorage === true,
				});
			}
			s3.invalidateClientCache(connection.id);
			return broadcastSnapshot(context);
		},
		"connection:remove": async (_event, id) => {
			const connectionId = normalizeConnectionId(id);
			const connection = configStore.findConnection(connectionId);
			await configStore.removeConnection(connectionId);
			if (connection) {
				await secretStore.deleteSecret(connection);
			}
			s3.invalidateClientCache(connectionId);
			return broadcastSnapshot(context);
		},
		"connection:test": async (_event, id) => {
			const result = await s3.testConnection(normalizeConnectionId(id));
			await context.broadcast();
			return result;
		},
		"import:candidates": async () => (await discoverImportCandidates()).candidates,
		"import:connection": async (_event, candidateId, acceptedHttpWarning = false, acceptPlaintextStorage = false) => {
			const material = await loadImportMaterial(
				normalizeRequiredId(candidateId, "Import candidate id must be a non-empty string."),
			);
			const secret = normalizeSecretPayload(material?.secret);
			if (!material || !secret) {
				throw new Error("Selected import source has no readable secret material.");
			}
			const endpoint = material.candidate.endpoint ?? "";
			const provider = material.candidate.provider ?? "custom";
			const requiresHttpWarning =
				material.candidate.requiresHttpWarning === true ||
				requiresHttpCredentialWarning(endpoint, hasSecretMaterial(secret));
			if (requiresHttpWarning && acceptedHttpWarning !== true) {
				throw new Error("Import requires explicit acceptance of the unencrypted HTTP warning.");
			}
			const template = getProviderTemplate(provider);
			const connection = await createConnectionWithSecret(context, {
				displayName: material.candidate.displayName,
				provider,
				endpoint: endpoint || template.endpointHint,
				region: material.candidate.region ?? template.regionHint,
				addressing: material.candidate.addressing ?? template.addressingHint,
				skipTlsVerify: false,
				acceptedHttpWarning: requiresHttpWarning,
				acceptedTlsWarning: false,
				pinnedBuckets: [],
				secret,
				acceptPlaintextStorage: acceptPlaintextStorage === true,
			});
			s3.invalidateClientCache(connection.id);
			return broadcastSnapshot(context);
		},
	} satisfies Partial<IpcHandlers>;
}

async function createConnectionWithSecret(
	{ configStore, secretStore }: IpcContext,
	input: CreateConnectionInput,
): Promise<ConnectionMetadata> {
	const connection = await configStore.upsertConnection(input);
	try {
		await secretStore.saveSecret(connection, input.secret, {
			allowPlaintextFallback: input.acceptPlaintextStorage === true,
		});
	} catch (saveError) {
		try {
			await configStore.removeConnection(connection.id);
		} catch (rollbackError) {
			// Electron forwards only the message to the renderer, so include both failures there.
			throw new AggregateError(
				[saveError, rollbackError],
				`${CONNECTION_CREATION_ROLLBACK_FAILED_ERROR} The unfinished connection may remain. Restart Bucky and remove it before retrying. Credential save: ${errorMessage(saveError)} Cleanup: ${errorMessage(rollbackError)}`,
				{ cause: saveError },
			);
		}
		throw saveError;
	}
	return connection;
}

function errorMessage(error: unknown): string {
	return redactText(error instanceof Error ? error.message : String(error));
}

const HTTP_WARNING_ERROR = "Connection requires explicit acceptance of the unencrypted HTTP warning.";
const TLS_WARNING_ERROR = "Connection requires explicit acceptance of the disabled TLS verification warning.";

function assertAcceptedHttpWarningForCreate(input: CreateConnectionInput): void {
	if (
		requiresHttpCredentialWarning(input.endpoint, hasSecretMaterial(input.secret)) &&
		input.acceptedHttpWarning !== true
	) {
		throw new Error(HTTP_WARNING_ERROR);
	}
}

function assertAcceptedHttpWarningForUpdate(input: UpdateConnectionInput, existing: ConnectionMetadata): void {
	const warningRelevant =
		input.endpoint !== undefined || input.secret !== undefined || input.acceptedHttpWarning !== undefined;
	if (!warningRelevant) {
		return;
	}
	const endpoint = input.endpoint ?? existing.endpoint;
	const hasSecret = input.secret ? hasSecretMaterial(input.secret) : hasStoredSecret(existing);
	const acceptedHttpWarning = input.acceptedHttpWarning ?? existing.acceptedHttpWarning;
	if (requiresHttpCredentialWarning(endpoint, hasSecret) && acceptedHttpWarning !== true) {
		throw new Error(HTTP_WARNING_ERROR);
	}
}

function assertAcceptedTlsWarningForCreate(input: CreateConnectionInput): void {
	if (input.skipTlsVerify && hasSecretMaterial(input.secret) && input.acceptedTlsWarning !== true) {
		throw new Error(TLS_WARNING_ERROR);
	}
}

function assertAcceptedTlsWarningForUpdate(input: UpdateConnectionInput, existing: ConnectionMetadata): void {
	const warningRelevant =
		input.skipTlsVerify !== undefined || input.secret !== undefined || input.acceptedTlsWarning !== undefined;
	if (!warningRelevant) {
		return;
	}
	const skipTlsVerify = input.skipTlsVerify ?? existing.skipTlsVerify;
	const hasSecret = input.secret ? hasSecretMaterial(input.secret) : hasStoredSecret(existing);
	const acceptedTlsWarning = input.acceptedTlsWarning ?? existing.acceptedTlsWarning;
	if (skipTlsVerify && hasSecret && acceptedTlsWarning !== true) {
		throw new Error(TLS_WARNING_ERROR);
	}
}

function requiresHttpCredentialWarning(endpoint: unknown, hasSecret: boolean): boolean {
	return typeof endpoint === "string" && endpoint.trim().toLowerCase().startsWith("http://") && hasSecret;
}

function hasSecretMaterial(secret: SecretPayload | undefined): boolean {
	const secretAccessKey = typeof secret?.secretAccessKey === "string" ? secret.secretAccessKey : "";
	const sessionToken = typeof secret?.sessionToken === "string" ? secret.sessionToken : "";
	return Boolean(secretAccessKey.trim() || sessionToken.trim());
}

function hasStoredSecret(connection: ConnectionMetadata): boolean {
	return Boolean(
		connection.maskedAccessKeyId.trim() ||
		(connection.plaintextSecret && hasSecretMaterial(connection.plaintextSecret)),
	);
}

const INVALID_CONNECTION_INPUT_ERROR = "Connection input must be an object.";
const INVALID_SECRET_ERROR = "Connection credentials require string access key ID and secret access key.";

function normalizeCreateConnectionInput(input: unknown): CreateConnectionInput {
	if (!isRecord(input)) {
		throw new Error(INVALID_CONNECTION_INPUT_ERROR);
	}
	const secret = normalizeSecretPayload(input.secret);
	if (!secret) {
		throw new Error(INVALID_SECRET_ERROR);
	}
	return {
		displayName: normalizeRequiredString(input.displayName, "Connection display name"),
		provider: normalizeProviderTemplateId(input.provider),
		endpoint: normalizeRequiredString(input.endpoint, "Connection endpoint"),
		region: normalizeRequiredString(input.region, "Connection region"),
		addressing: normalizeAddressingMode(input.addressing),
		customCaBundlePath: normalizeOptionalUntrimmedString(input.customCaBundlePath, "Custom CA bundle path"),
		skipTlsVerify: input.skipTlsVerify === true,
		acceptedHttpWarning: input.acceptedHttpWarning === true,
		acceptedTlsWarning: input.acceptedTlsWarning === true,
		acceptPlaintextStorage: input.acceptPlaintextStorage === true,
		pinnedBuckets: normalizePinnedBuckets(input.pinnedBuckets),
		secret,
	};
}

function normalizeUpdateConnectionInput(input: unknown): UpdateConnectionInput {
	if (!isRecord(input)) {
		throw new Error(INVALID_CONNECTION_INPUT_ERROR);
	}
	const normalized: UpdateConnectionInput = {
		id: normalizeRequiredId(input.id, "Connection update requires a string connection id.") as ConnectionId,
	};
	if (input.displayName !== undefined) {
		normalized.displayName = normalizeRequiredString(input.displayName, "Connection display name");
	}
	if (input.provider !== undefined) {
		normalized.provider = normalizeProviderTemplateId(input.provider);
	}
	if (input.endpoint !== undefined) {
		normalized.endpoint = normalizeRequiredString(input.endpoint, "Connection endpoint");
	}
	if (input.region !== undefined) {
		normalized.region = normalizeRequiredString(input.region, "Connection region");
	}
	if (input.addressing !== undefined) {
		normalized.addressing = normalizeAddressingMode(input.addressing);
	}
	if (Object.hasOwn(input, "customCaBundlePath")) {
		normalized.customCaBundlePath = normalizeOptionalUntrimmedString(input.customCaBundlePath, "Custom CA bundle path");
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

function normalizeProviderTemplateId(value: unknown): ProviderTemplateId {
	if (typeof value === "string" && PROVIDER_TEMPLATES.some((template) => template.id === value)) {
		return value as ProviderTemplateId;
	}
	throw new Error("Connection provider is not supported.");
}

function normalizeAddressingMode(value: unknown): AddressingMode {
	if (value === "path" || value === "virtual") {
		return value;
	}
	throw new Error("Connection addressing mode is not supported.");
}

function normalizePinnedBuckets(value: unknown): string[] {
	if (!Array.isArray(value)) {
		throw new Error("Pinned buckets must be an array.");
	}
	const buckets = new Set<string>();
	for (const item of value) {
		if (typeof item !== "string" || !item.trim()) {
			throw new Error("Pinned bucket names must be non-empty strings.");
		}
		buckets.add(item.trim());
	}
	return [...buckets];
}
