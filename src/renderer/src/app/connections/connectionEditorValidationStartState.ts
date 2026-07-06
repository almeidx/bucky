import type { ConnectionMetadata } from "../../../../shared/types.js";
import type { DialogState } from "../../state/dialogStore.js";
import { connectionTestingDialogState } from "./connectionEditorState.js";

export interface ConnectionEditorValidationStartState {
  connection: ConnectionMetadata;
  dialog: DialogState;
}

export function connectionEditorValidationStartState(
  dialog: DialogState,
  connectionToTest?: ConnectionMetadata,
): ConnectionEditorValidationStartState | undefined {
  const connection =
    connectionToTest ?? (dialog.kind === "connection" ? dialog.connection : undefined);
  if (!connection) {
    return undefined;
  }

  return {
    connection,
    dialog: connectionTestingDialogState(
      connection,
      dialog.kind === "connection" ? dialog.validation : connection.lastValidation,
    ),
  };
}
