import { isRecord } from "../../shared/guards.js";
import type { SecretPayload, StoredPlaintextSecret } from "../../shared/types.js";
import { normalizeOptionalTimestamp, normalizeOptionalTrimmedString } from "../normalization.js";

export function normalizeSecretPayload(value: unknown): SecretPayload | undefined {
	if (!isRecord(value)) {
		return undefined;
	}
	const accessKeyId = normalizeOptionalTrimmedString(value.accessKeyId);
	const secretAccessKey = normalizeOptionalTrimmedString(value.secretAccessKey);
	if (!accessKeyId || !secretAccessKey) {
		return undefined;
	}
	const sessionToken = normalizeOptionalTrimmedString(value.sessionToken);
	const sessionExpiresAt = normalizeOptionalTimestamp(value.sessionExpiresAt);
	return {
		accessKeyId,
		secretAccessKey,
		...(sessionToken ? { sessionToken } : {}),
		...(sessionExpiresAt ? { sessionExpiresAt } : {}),
	};
}

/** A plaintext secret is usable only with the time the user accepted plaintext storage. */
export function normalizeStoredPlaintextSecret(value: unknown): StoredPlaintextSecret | undefined {
	const secret = normalizeSecretPayload(value);
	const disclosureAcceptedAt = isRecord(value) ? normalizeOptionalTimestamp(value.disclosureAcceptedAt) : undefined;
	return secret && disclosureAcceptedAt ? { ...secret, disclosureAcceptedAt } : undefined;
}
