import type { ConnectionMetadata, ValidationResult } from "../../../../shared/types.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  connectionSnapshotRefreshFailedStatus,
  connectionTestFailureState,
  connectionTestedDialogState,
} from "./connectionEditorState.js";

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
  setDialog(connectionTestedDialogState(connection, validation));
  setObjectPage((current) => ({
    ...current,
    status: connectionSnapshotRefreshFailedStatus(error),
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
  setDialog(connectionTestedDialogState(connection, failure.validation));
  setObjectPage((current) => ({
    ...current,
    status: failure.status,
  }));
}
