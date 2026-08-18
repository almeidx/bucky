import { toast } from "sonner";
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
  connectionSaveRequest,
  isPlaintextConsentRequiredError,
} from "./connectionEditorState.js";

export interface ConnectionEditorSaveActionOptions {
  api: ConnectionEditorSaveApi;
  applyConfigSnapshot: ConnectionEditorApplyConfigSnapshot;
  dialog: DialogState;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function createConnectionEditorSaveAction({
  api,
  applyConfigSnapshot,
  dialog,
  setDialog,
  setObjectPage,
}: ConnectionEditorSaveActionOptions): ConnectionEditorActions["saveConnection"] {
  return async function saveConnection(values: ConnectionFormValues): Promise<void> {
    const editingConnection =
      dialog.kind === "connection" && dialog.connection ? dialog.connection : undefined;
    setDialog((current) =>
      current.kind === "connection" && current.error ? { ...current, error: undefined } : current,
    );
    try {
      const request = connectionSaveRequest(values, editingConnection?.id);
      const next =
        request.kind === "update"
          ? await api.updateConnection(request.input)
          : await api.createConnection(request.input);
      applyConfigSnapshot(next);
      setDialog({ kind: "none" });
      if (editingConnection) {
        toast.success("Connection saved.");
      }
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
            }
          : current,
      );
    }
  };
}
