import type {
  ConnectionId,
  ConnectionMetadata,
  RendererSnapshot,
  ValidationResult,
} from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";

export type ConnectionDialogState = Extract<DialogState, { kind: "connection" }>;

export function connectionEditorDialogState(connection: ConnectionMetadata): ConnectionDialogState {
  return {
    kind: "connection",
    connection,
    validation: connection.lastValidation,
  };
}

export function connectionTestingDialogState(
  connection: ConnectionMetadata,
  validation: ValidationResult | undefined,
): ConnectionDialogState {
  return {
    kind: "connection",
    connection,
    validation,
    testing: true,
  };
}

export function connectionTestedDialogState(
  connection: ConnectionMetadata,
  validation: ValidationResult,
  validationRefreshError?: string,
): ConnectionDialogState {
  return {
    announceValidation: true,
    kind: "connection",
    connection,
    validation,
    ...(validationRefreshError ? { validationRefreshError } : {}),
    testing: false,
  };
}

export function pendingConnectionValidationDialogUpdate(
  connectionId: ConnectionId,
  next: ConnectionDialogState,
): DialogStateUpdater {
  return (current) =>
    current.kind === "connection" &&
    current.testing === true &&
    current.connection?.id === connectionId
      ? next
      : current;
}

export function refreshedConnectionForValidation(
  snapshot: RendererSnapshot,
  fallback: ConnectionMetadata,
): ConnectionMetadata {
  return snapshot.config.connections.find((item) => item.id === fallback.id) ?? fallback;
}
