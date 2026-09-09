import type { ConnectionFormValues } from "../../components/connections/connectionFormTypes.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import type {
  ConnectionEditorApplyConfigSnapshot,
  ConnectionEditorActions,
  ConnectionEditorSaveApi,
} from "./connectionEditorActionTypes.js";
import {
  connectionSaveFailedStatus,
  isConnectionCreationRollbackFailedError,
  isPlaintextConsentRequiredError,
} from "./connectionEditorFailureState.js";
import { connectionSaveRequest } from "./connectionEditorInputState.js";

export interface ConnectionEditorSaveActionOptions {
  api: ConnectionEditorSaveApi;
  applyConfigSnapshot: ConnectionEditorApplyConfigSnapshot;
  latestDialog(): DialogState;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function createConnectionEditorSaveAction({
  api,
  applyConfigSnapshot,
  latestDialog,
  setDialog,
  setObjectPage,
}: ConnectionEditorSaveActionOptions): ConnectionEditorActions["saveConnection"] {
  return async function saveConnection(values: ConnectionFormValues): Promise<void> {
    const dialog = latestDialog();
    const editingConnection =
      dialog.kind === "connection" && dialog.connection ? dialog.connection : undefined;
    try {
      const request = connectionSaveRequest(values, editingConnection?.id);
      const next =
        request.kind === "update"
          ? await api.updateConnection(request.input)
          : await api.createConnection(request.input);
      applyConfigSnapshot(next);
      setDialog({ kind: "none" });
    } catch (error) {
      const failure = connectionSaveFailedStatus(error);
      const plaintextConsentRequired = isPlaintextConsentRequiredError(error);
      setObjectPage((current) => ({
        ...current,
        status: failure,
      }));
      setDialog((current) =>
        current.kind === "connection"
          ? {
              ...current,
              error: plaintextConsentRequired ? undefined : failure,
              ...(plaintextConsentRequired ? { plaintextConsentRequired: true } : {}),
              ...(isConnectionCreationRollbackFailedError(error)
                ? { plaintextConsentRequired: false }
                : {}),
            }
          : current,
      );
    }
  };
}
