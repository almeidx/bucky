import { getProviderTemplate } from "../../../../shared/providerTemplates.js";
import type { ConnectionMetadata, ImportCandidate } from "../../../../shared/types.js";

export function providerDisplayName(provider: ConnectionMetadata["provider"]): string {
	return getProviderTemplate(provider).name;
}

export function redactedEndpointPreview(endpoint: string | undefined): string {
	const trimmed = endpoint?.trim() ?? "";
	if (!trimmed) {
		return "";
	}
	try {
		const parsed = new URL(trimmed);
		return `${parsed.protocol}//${parsed.host}`;
	} catch {
		return isHttpEndpoint(trimmed) ? "HTTP endpoint" : "Endpoint unavailable";
	}
}

export function isHttpEndpoint(endpoint: string | undefined): boolean {
	return endpoint?.trim().toLowerCase().startsWith("http://") ?? false;
}

/** Whether a detected profile can be imported: it carries a secret and nothing else rules it out. */
export function isImportCandidateAvailable(candidate: ImportCandidate): boolean {
	return candidate.hasSecret && candidate.unavailableReason === undefined;
}

export function importSourceLabel(source: ImportCandidate["source"]): string {
	return source === "aws" ? "AWS CLI" : "rclone";
}

export function requiresImportHttpWarning(candidate: ImportCandidate): boolean {
	return candidate.requiresHttpWarning ?? Boolean(isHttpEndpoint(candidate.endpoint) && candidate.hasSecret);
}

export function connectionHasStoredSecret(connection: ConnectionMetadata | undefined): boolean {
	return Boolean(connection && (connection.maskedAccessKeyId.trim() || connection.secretStorage === "plaintext"));
}
