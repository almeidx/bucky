import { getProviderTemplate } from "../../../../shared/providerTemplates.js";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { connectionHasStoredSecret, isHttpEndpoint } from "./connectionHelpers.js";

// The connection form as data: its values, how a provider template fills the
// endpoint fields, what the current values require of the user, and what
// keeps the form from being saved.

export interface ConnectionFormValues {
	displayName: string;
	provider: ConnectionMetadata["provider"];
	endpoint: string;
	region: string;
	addressing: ConnectionMetadata["addressing"];
	accessKeyId: string;
	secretAccessKey: string;
	sessionToken: string;
	sessionExpiresAt: string;
	customCaBundlePath: string;
	skipTlsVerify: boolean;
	acceptedHttpWarning: boolean;
	acceptedTlsWarning: boolean;
	acceptPlaintextStorage: boolean;
	pinnedBuckets: string;
}

interface ConnectionFormEditedFields {
	addressing: boolean;
	endpoint: boolean;
	region: boolean;
}

export type ProviderTemplateFieldUpdates = Partial<Pick<ConnectionFormValues, "addressing" | "endpoint" | "region">>;

export function connectionFormDefaultValues(connection?: ConnectionMetadata): ConnectionFormValues {
	const initialProvider = connection?.provider ?? "custom";
	const initialTemplate = getProviderTemplate(initialProvider);

	return {
		displayName: connection?.displayName ?? "",
		provider: initialProvider,
		endpoint: connection?.endpoint ?? "",
		region: connection?.region ?? initialTemplate.regionHint,
		addressing: connection?.addressing ?? initialTemplate.addressingHint,
		accessKeyId: "",
		secretAccessKey: "",
		sessionToken: "",
		sessionExpiresAt: "",
		customCaBundlePath: connection?.customCaBundlePath ?? "",
		skipTlsVerify: Boolean(connection?.skipTlsVerify),
		acceptedHttpWarning: Boolean(connection?.acceptedHttpWarning),
		acceptedTlsWarning: Boolean(connection?.acceptedTlsWarning),
		acceptPlaintextStorage: false,
		pinnedBuckets: connection?.pinnedBuckets.join("\n") ?? "",
	};
}

export function initialConnectionFormEditedFields(connection?: ConnectionMetadata): ConnectionFormEditedFields {
	const edited = Boolean(connection);
	return {
		addressing: edited,
		endpoint: edited,
		region: edited,
	};
}

export function providerTemplateFieldUpdates(
	provider: ConnectionFormValues["provider"],
	editedFields: ConnectionFormEditedFields,
): ProviderTemplateFieldUpdates {
	const template = getProviderTemplate(provider);
	return {
		...(editedFields.endpoint ? {} : { endpoint: template.endpointHint }),
		...(editedFields.region ? {} : { region: template.regionHint }),
		...(editedFields.addressing ? {} : { addressing: template.addressingHint }),
	};
}

export interface ConnectionFormViewState {
	missingCredentialPair: boolean;
	requiresCredentialPair: boolean;
	requiresHttpWarning: boolean;
	requiresTlsWarning: boolean;
	requiresPlaintextConsent: boolean;
}

export interface ConnectionFormSecurityOptions {
	forcePlaintextConsent?: boolean;
	keyringAvailable?: boolean;
}

export function connectionFormViewState(
	values: ConnectionFormValues,
	connection?: ConnectionMetadata,
	{ forcePlaintextConsent = false, keyringAvailable }: ConnectionFormSecurityOptions = {},
): ConnectionFormViewState {
	const replacingCredentials = hasCredentialFieldValue(values);
	const requiresCredentialPair = !connection || replacingCredentials;
	const missingCredentialPair =
		Boolean(connection) && replacingCredentials && !(values.accessKeyId && values.secretAccessKey);
	const requiresHttpWarning =
		isHttpEndpoint(values.endpoint) &&
		Boolean(
			values.accessKeyId || values.secretAccessKey || values.sessionToken || connectionHasStoredSecret(connection),
		);
	const requiresTlsWarning =
		values.skipTlsVerify &&
		Boolean(
			values.accessKeyId || values.secretAccessKey || values.sessionToken || connectionHasStoredSecret(connection),
		);
	const requiresPlaintextConsent =
		(!connection || replacingCredentials) && (keyringAvailable === false || forcePlaintextConsent);

	return {
		missingCredentialPair,
		requiresCredentialPair,
		requiresHttpWarning,
		requiresTlsWarning,
		requiresPlaintextConsent,
	};
}

function hasCredentialFieldValue(values: ConnectionFormValues): boolean {
	return Boolean(values.accessKeyId || values.secretAccessKey || values.sessionToken || values.sessionExpiresAt);
}

type ConnectionFormSubmitFieldErrors = Partial<Record<keyof ConnectionFormValues, string>>;

interface ConnectionFormSubmitErrors {
	fields: ConnectionFormSubmitFieldErrors;
}

export function validateConnectionFormSubmit(
	values: ConnectionFormValues,
	connection?: ConnectionMetadata,
	options?: ConnectionFormSecurityOptions,
): ConnectionFormSubmitErrors | undefined {
	const fields: ConnectionFormSubmitFieldErrors = {};
	const viewState = connectionFormViewState(values, connection, options);

	requireText(fields, values, "displayName", "Display name is required.");
	requireText(fields, values, "endpoint", "Endpoint URL is required.");
	requireText(fields, values, "region", "Region is required.");

	if (viewState.requiresCredentialPair) {
		requireText(fields, values, "accessKeyId", "Access key ID is required.");
		requireText(fields, values, "secretAccessKey", "Secret access key is required.");
	}

	if (viewState.requiresHttpWarning && !values.acceptedHttpWarning) {
		fields.acceptedHttpWarning = "Accept the HTTP credential warning to save this connection.";
	}
	if (viewState.requiresTlsWarning && !values.acceptedTlsWarning) {
		fields.acceptedTlsWarning = "Accept the TLS verification warning to save this connection.";
	}
	if (viewState.requiresPlaintextConsent && !values.acceptPlaintextStorage) {
		fields.acceptPlaintextStorage = "Accept plaintext credential storage to save this connection.";
	}

	return Object.keys(fields).length > 0 ? { fields } : undefined;
}

function requireText(
	fields: ConnectionFormSubmitFieldErrors,
	values: ConnectionFormValues,
	name: keyof ConnectionFormValues,
	message: string,
): void {
	const value = values[name];
	if (typeof value === "string" && value.trim() === "") {
		fields[name] = message;
	}
}
