import type { ConnectionMetadata } from "../../../../shared/types.js";
import { useRendererActiveConnection, useRendererCapabilityWarnings } from "../../state/rendererSnapshotStore.js";
import { useDismissedWarningKeys } from "../../state/transferActivityStore.js";
import { connectionHasStoredSecret, isHttpEndpoint } from "../connections/connectionHelpers.js";
import type { StatusWarning } from "./StatusWarningStack.js";

/** The warnings to show above the workspace: runtime capability and active-connection risks not yet dismissed. */
export function useStatusWarnings(): StatusWarning[] {
	const activeConnection = useRendererActiveConnection();
	const capabilityWarnings = useRendererCapabilityWarnings();
	const dismissedWarningKeys = useDismissedWarningKeys();
	return buildStatusWarningModel({ activeConnection, capabilityWarnings, dismissedWarningKeys });
}

export interface StatusWarningModelOptions {
	activeConnection?: ConnectionMetadata;
	capabilityWarnings: readonly string[];
	dismissedWarningKeys: ReadonlySet<string>;
}

export function buildStatusWarningModel({
	activeConnection,
	capabilityWarnings,
	dismissedWarningKeys,
}: StatusWarningModelOptions): StatusWarning[] {
	return [
		...capabilityWarnings
			.filter((message) => !isSetupOnlyCapabilityWarning(message))
			.map((message) => ({
				key: `capability:${message}`,
				kind: "runtime" as const,
				message,
			})),
		...connectionTlsWarnings(activeConnection),
		...connectionHttpCredentialWarnings(activeConnection),
	].filter((warning) => !dismissedWarningKeys.has(warning.key));
}

function connectionTlsWarnings(connection: ConnectionMetadata | undefined): StatusWarning[] {
	if (!connection?.skipTlsVerify) {
		return [];
	}
	return [
		{
			key: `connection:${connection.id}:tls:${connection.updatedAt}`,
			kind: "tls",
			message: "TLS verification is disabled for this connection.",
		},
	];
}

function connectionHttpCredentialWarnings(connection: ConnectionMetadata | undefined): StatusWarning[] {
	if (!shouldShowHttpCredentialWarning(connection)) {
		return [];
	}
	return [
		{
			key: `connection:${connection.id}:http:${connection.updatedAt}`,
			kind: "http",
			message: "This endpoint sends credentials over unencrypted HTTP.",
		},
	];
}

function shouldShowHttpCredentialWarning(connection?: ConnectionMetadata): connection is ConnectionMetadata {
	return Boolean(
		connection &&
		isHttpEndpoint(connection.endpoint) &&
		connectionHasStoredSecret(connection) &&
		!connection.acceptedHttpWarning,
	);
}

export function isImportCapabilityWarning(message: string): boolean {
	return (
		/import/iu.test(message) &&
		/(?:aws cli|rclone|source|file)/iu.test(message) &&
		/(?:unreadable|absent|unavailable)/iu.test(message)
	);
}

export function isSecretStorageCapabilityWarning(message: string): boolean {
	return /(?:secure credential storage|secret service|keyring|plaintext fallback)/iu.test(message);
}

export function isSetupOnlyCapabilityWarning(message: string): boolean {
	return isImportCapabilityWarning(message) || isSecretStorageCapabilityWarning(message);
}
