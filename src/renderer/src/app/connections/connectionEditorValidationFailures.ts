import type { ConnectionMetadata, ValidationResult } from "../../../../shared/types.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  connectionTestedDialogState,
  pendingConnectionValidationDialogUpdate,
} from "./connectionEditorDialogState.js";
import {
  connectionSnapshotRefreshFailedStatus,
  connectionTestFailureState,
} from "./connectionEditorFailureState.js";

export function applyConnectionEditorSnapshotRefreshFailure({
  connection,
  error,
  setDialog,
  setObjectPage,
  validation,
}: {
  connection: ConnectionMetadata;
  error: unknown;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
  validation: ValidationResult;
}): void {
  const refreshError = connectionSnapshotRefreshFailedStatus(error);
  setDialog(
    pendingConnectionValidationDialogUpdate(
      connection.id,
      connectionTestedDialogState(connection, validation, refreshError),
    ),
  );
  setObjectPage((current) => ({
    ...current,
    status: refreshError,
  }));
}

export function applyConnectionEditorValidationFailure({
  checkedAt,
  connection,
  error,
  setDialog,
  setObjectPage,
}: {
  checkedAt: string;
  connection: ConnectionMetadata;
  error: unknown;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}): void {
  const failure = connectionTestFailureState(error, checkedAt);
  setDialog(
    pendingConnectionValidationDialogUpdate(
      connection.id,
      connectionTestedDialogState(connection, failure.validation),
    ),
  );
  setObjectPage((current) => ({
    ...current,
    status: failure.status,
  }));
}
