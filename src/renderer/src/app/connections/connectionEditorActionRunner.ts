import type { ConnectionMetadata } from "../../../../shared/types.js";
import type {
  ConnectionEditorActionRunnerOptions,
  ConnectionEditorActions,
} from "./connectionEditorActionTypes.js";
import { createConnectionEditorSaveAction } from "./connectionEditorSaveAction.js";
import { connectionEditorDialogState } from "./connectionEditorDialogState.js";
import { createConnectionEditorValidationAction } from "./connectionEditorValidationAction.js";

export type {
  ConnectionEditorActionRunnerOptions,
  ConnectionEditorActions,
  ConnectionEditorApi,
} from "./connectionEditorActionTypes.js";

export function createConnectionEditorActions({
  activeTab,
  api,
  applyConfigSnapshot,
  latestActiveTab,
  latestDialog,
  loadBuckets,
  setDialog,
  setObjectPage,
  setTestingConnectionId,
}: ConnectionEditorActionRunnerOptions): ConnectionEditorActions {
  function openConnectionEditor(connectionToEdit: ConnectionMetadata): void {
    setDialog(connectionEditorDialogState(connectionToEdit));
  }

  return {
    openConnectionEditor,
    saveConnection: createConnectionEditorSaveAction({
      api,
      applyConfigSnapshot,
      latestDialog,
      setDialog,
      setObjectPage,
    }),
    testConnectionFromEditor: createConnectionEditorValidationAction({
      activeTab,
      api,
      applyConfigSnapshot,
      latestActiveTab,
      latestDialog,
      loadBuckets,
      setDialog,
      setObjectPage,
      setTestingConnectionId,
    }),
  };
}
