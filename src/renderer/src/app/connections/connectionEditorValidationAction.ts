import { type BrowseTabState, type ConnectionMetadata } from "../../../../shared/types.js";
import { type OptionalConnectionUpdater } from "../../state/appUiStore.js";
import { connectionDialogSourceFromTab } from "../../state/dialogSourceHelpers.js";
import { type DialogState, type DialogStateUpdater } from "../../state/dialogStore.js";
import { type ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  type ConnectionEditorActions,
  type ConnectionEditorApplyConfigSnapshot,
  type ConnectionEditorLoadBuckets,
  type ConnectionEditorValidationApi,
} from "./connectionEditorActionTypes.js";
import { connectionTestingDialogState } from "./connectionEditorState.js";
import {
  applyConnectionEditorSnapshotRefreshFailure,
  applyConnectionEditorValidationFailure,
} from "./connectionEditorValidationFailures.js";
import { applyConnectionEditorValidationSuccess } from "./connectionEditorValidationSuccess.js";

export interface ConnectionEditorValidationActionOptions {
  activeTab?: BrowseTabState;
  api: ConnectionEditorValidationApi;
  applyConfigSnapshot: ConnectionEditorApplyConfigSnapshot;
  dialog: DialogState;
  latestActiveTab(): BrowseTabState | undefined;
  loadBuckets: ConnectionEditorLoadBuckets;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
  setTestingConnectionId(update: OptionalConnectionUpdater): void;
}

export function createConnectionEditorValidationAction({
  activeTab,
  api,
  applyConfigSnapshot,
  dialog,
  latestActiveTab,
  loadBuckets,
  setDialog,
  setObjectPage,
  setTestingConnectionId,
}: ConnectionEditorValidationActionOptions): ConnectionEditorActions["testConnectionFromEditor"] {
  return async function testConnectionFromEditor(
    connectionToTest?: ConnectionMetadata,
  ): Promise<void> {
    const startState = connectionEditorValidationStartState(dialog, connectionToTest);
    if (!startState) {
      return;
    }
    const { connection } = startState;
    const source = connectionDialogSourceFromTab(activeTab);
    setDialog(startState.dialog);
    setTestingConnectionId(connection.id);
    try {
      const validation = await api.testConnection(connection.id);
      try {
        await applyConnectionEditorValidationSuccess({
          api,
          applyConfigSnapshot,
          connection,
          latestActiveTab,
          loadBuckets,
          setDialog,
          source,
          validation,
        });
      } catch (error) {
        applyConnectionEditorSnapshotRefreshFailure({
          connection,
          error,
          setDialog,
          setObjectPage,
          validation,
        });
      }
    } catch (error) {
      applyConnectionEditorValidationFailure({
        checkedAt: new Date().toISOString(),
        connection,
        error,
        setDialog,
        setObjectPage,
      });
    } finally {
      setTestingConnectionId((current) => (current === connection.id ? undefined : current));
    }
  };
}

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
