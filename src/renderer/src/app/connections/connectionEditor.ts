import {
	CONNECTION_CREATION_ROLLBACK_FAILED_ERROR,
	PLAINTEXT_CONSENT_REQUIRED_ERROR,
} from "../../../../shared/constants.js";
import type {
	ConnectionId,
	ConnectionMetadata,
	CreateConnectionInput,
	RendererSnapshot,
	SecretPayload,
	UpdateConnectionInput,
	ValidationResult,
} from "../../../../shared/types.js";
import type { ConnectionFormValues } from "../../components/connections/connectionFormTypes.js";
import { setTestingConnectionId } from "../../state/appUiStore.js";
import { isActiveConnectionDialogSource } from "../../state/dialogSourceActiveGuards.js";
import { connectionDialogSourceFromTab } from "../../state/dialogSourceFactories.js";
import { type DialogState, getDialogState, setDialog } from "../../state/dialogStore.js";
import { setObjectPage } from "../../state/objectPageStore.js";
import { applyConfigSnapshot, getRendererActiveTab } from "../../state/rendererSnapshotStore.js";
import { loadBuckets } from "../buckets/bucketList.js";
import { buckyApi } from "../buckyApi.js";
import { normalizedProviderError, userActionErrorMessage } from "../state/appErrorState.js";

export type ConnectionSaveRequest =
	| { kind: "create"; input: CreateConnectionInput }
	| { kind: "update"; input: UpdateConnectionInput };

export interface ConnectionTestFailureState {
	message: string;
	status: string;
	validation: ValidationResult;
}

export interface ConnectionEditorValidationStartState {
	connection: ConnectionMetadata;
	dialog: DialogState;
}

export function openNewConnectionDialog(): void {
	setDialog({ kind: "connection" });
}

export function openConnectionEditor(connection: ConnectionMetadata): void {
	setDialog({ kind: "connection", connection, validation: connection.lastValidation });
}

/** Rediscovers a connection's buckets, keeping the ones already listed when discovery fails. */
export async function refreshBuckets(connection: ConnectionMetadata): Promise<void> {
	await loadBuckets(connection.id, {
		preserveOnError: true,
		source: connectionDialogSourceFromTab(getRendererActiveTab()),
	});
}

/**
 * Saves the editor form: updates the connection the open dialog is editing, or
 * creates a new one, then closes the dialog. A failure stays in the dialog; a
 * save refused for want of plaintext-storage consent asks for it instead.
 */
export async function saveConnection(values: ConnectionFormValues): Promise<void> {
	const dialog = getDialogState();
	const editingConnectionId = dialog.kind === "connection" ? dialog.connection?.id : undefined;
	try {
		const request = connectionSaveRequest(values, editingConnectionId);
		const next =
			request.kind === "update"
				? await buckyApi().updateConnection(request.input)
				: await buckyApi().createConnection(request.input);
		applyConfigSnapshot(next);
		setDialog({ kind: "none" });
	} catch (error) {
		const failure = `Connection save failed: ${userActionErrorMessage(error)}`;
		const plaintextConsentRequired = isPlaintextConsentRequiredError(error);
		const rollbackFailed = userActionErrorMessage(error).includes(CONNECTION_CREATION_ROLLBACK_FAILED_ERROR);
		setObjectPage((current) => ({ ...current, status: failure }));
		setDialog((current) =>
			current.kind === "connection"
				? {
						...current,
						error: plaintextConsentRequired ? undefined : failure,
						...(plaintextConsentRequired ? { plaintextConsentRequired: true } : {}),
						...(rollbackFailed ? { plaintextConsentRequired: false } : {}),
					}
				: current,
		);
	}
}

/**
 * Tests `connectionToTest`, or the connection the open editor dialog is
 * editing, and shows the result in the dialog. A passing test also refreshes
 * the config and, when the connection is the active tab's, its bucket list.
 */
export async function testConnectionFromEditor(connectionToTest?: ConnectionMetadata): Promise<void> {
	const startState = connectionEditorValidationStartState(getDialogState(), connectionToTest);
	if (!startState) {
		return;
	}
	const { connection } = startState;
	const source = connectionDialogSourceFromTab(getRendererActiveTab());
	setDialog(startState.dialog);
	setTestingConnectionId(connection.id);
	try {
		const validation = await buckyApi().testConnection(connection.id);
		try {
			const next = await buckyApi().snapshot();
			applyConfigSnapshot(next);
			showConnectionTestResult(refreshedConnectionForValidation(next, connection), validation);
			const refreshedActiveTab = next.state.tabs.find((tab) => tab.id === next.state.activeTabId);
			if (
				refreshedActiveTab?.connectionId === connection.id &&
				(!source || isActiveConnectionDialogSource(getRendererActiveTab(), source))
			) {
				void loadBuckets(connection.id, source ? { source } : {});
			}
		} catch (error) {
			const refreshError = `Connection snapshot refresh failed: ${userActionErrorMessage(error)}`;
			showConnectionTestResult(connection, validation, refreshError);
			setObjectPage((current) => ({ ...current, status: refreshError }));
		}
	} catch (error) {
		const failure = connectionTestFailureState(error, new Date().toISOString());
		showConnectionTestResult(connection, failure.validation);
		setObjectPage((current) => ({ ...current, status: failure.status }));
	} finally {
		setTestingConnectionId((current) => (current === connection.id ? undefined : current));
	}
}

export function connectionEditorValidationStartState(
	dialog: DialogState,
	connectionToTest?: ConnectionMetadata,
): ConnectionEditorValidationStartState | undefined {
	const connection = connectionToTest ?? (dialog.kind === "connection" ? dialog.connection : undefined);
	if (!connection) {
		return undefined;
	}

	return {
		connection,
		dialog: {
			kind: "connection",
			connection,
			validation: dialog.kind === "connection" ? dialog.validation : connection.lastValidation,
			testing: true,
		},
	};
}

export function refreshedConnectionForValidation(
	snapshot: RendererSnapshot,
	fallback: ConnectionMetadata,
): ConnectionMetadata {
	return snapshot.config.connections.find((item) => item.id === fallback.id) ?? fallback;
}

export function connectionTestFailureState(error: unknown, checkedAt: string): ConnectionTestFailureState {
	const normalizedError = normalizedProviderError(error);
	const message = normalizedError?.message.trim() || userActionErrorMessage(error);
	return {
		message,
		status: `Connection test failed: ${message}`,
		validation: {
			ok: false,
			checkedAt,
			message,
			...(normalizedError ? { error: normalizedError } : {}),
		},
	};
}

export function isPlaintextConsentRequiredError(error: unknown): boolean {
	const message = userActionErrorMessage(error);
	return (
		!message.includes(CONNECTION_CREATION_ROLLBACK_FAILED_ERROR) && message.includes(PLAINTEXT_CONSENT_REQUIRED_ERROR)
	);
}

export function connectionInputFromValues(values: ConnectionFormValues): Omit<CreateConnectionInput, "secret"> {
	return {
		displayName: values.displayName,
		provider: values.provider,
		endpoint: values.endpoint,
		region: values.region,
		addressing: values.addressing,
		customCaBundlePath: stringOrUndefined(values.customCaBundlePath),
		skipTlsVerify: values.skipTlsVerify,
		acceptedHttpWarning: values.acceptedHttpWarning,
		acceptedTlsWarning: values.acceptedTlsWarning,
		acceptPlaintextStorage: values.acceptPlaintextStorage,
		pinnedBuckets: parsePinnedBuckets(values.pinnedBuckets),
	};
}

export function connectionSecretFromValues(values: ConnectionFormValues): SecretPayload {
	return {
		accessKeyId: values.accessKeyId,
		secretAccessKey: values.secretAccessKey,
		sessionToken: stringOrUndefined(values.sessionToken),
		sessionExpiresAt: stringOrUndefined(values.sessionExpiresAt),
	};
}

export function createConnectionInputFromValues(values: ConnectionFormValues): CreateConnectionInput {
	return {
		...connectionInputFromValues(values),
		secret: connectionSecretFromValues(values),
	};
}

/** An edit replaces the stored secret only when both key fields were filled in. */
export function updateConnectionInputFromValues(
	connectionId: ConnectionId,
	values: ConnectionFormValues,
): UpdateConnectionInput {
	const secret = connectionSecretFromValues(values);
	return {
		...connectionInputFromValues(values),
		id: connectionId,
		...(secret.accessKeyId && secret.secretAccessKey ? { secret } : {}),
	};
}

export function connectionSaveRequest(
	values: ConnectionFormValues,
	editingConnectionId?: ConnectionId,
): ConnectionSaveRequest {
	return editingConnectionId
		? { kind: "update", input: updateConnectionInputFromValues(editingConnectionId, values) }
		: { kind: "create", input: createConnectionInputFromValues(values) };
}

export function parsePinnedBuckets(value: string): string[] {
	return value
		.split(/[,\n]/u)
		.map((bucket) => bucket.trim())
		.filter(Boolean);
}

export function stringOrUndefined(value: string | undefined): string | undefined {
	const trimmed = value?.trim() ?? "";
	return trimmed ? trimmed : undefined;
}

// A result lands only while the dialog still waits on this connection's test:
// the user may have closed it or opened another connection in the meantime.
function showConnectionTestResult(
	connection: ConnectionMetadata,
	validation: ValidationResult,
	validationRefreshError?: string,
): void {
	setDialog((current) =>
		current.kind === "connection" && current.testing === true && current.connection?.id === connection.id
			? {
					announceValidation: true,
					kind: "connection",
					connection,
					validation,
					...(validationRefreshError ? { validationRefreshError } : {}),
					testing: false,
				}
			: current,
	);
}
