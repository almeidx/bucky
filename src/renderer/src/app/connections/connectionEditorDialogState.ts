import type {
  ConnectionMetadata,
  RendererSnapshot,
  ValidationResult,
} from "../../../../shared/types.js";
import type { DialogState } from "../../state/dialogStore.js";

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
): ConnectionDialogState {
  return {
    kind: "connection",
    connection,
    validation,
    testing: false,
  };
}

export function refreshedConnectionForValidation(
  snapshot: RendererSnapshot,
  fallback: ConnectionMetadata,
): ConnectionMetadata {
  return snapshot.config.connections.find((item) => item.id === fallback.id) ?? fallback;
}
