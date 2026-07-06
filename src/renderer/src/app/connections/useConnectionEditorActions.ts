import {
  createConnectionEditorActions,
  type ConnectionEditorActions,
  type ConnectionEditorActionRunnerOptions,
} from "./connectionEditorActionRunner.js";

type ConnectionEditorActionsOptions = ConnectionEditorActionRunnerOptions;

export type { ConnectionEditorActions } from "./connectionEditorActionRunner.js";

export function useConnectionEditorActions({
  activeTab,
  api,
  dialog,
  applyConfigSnapshot,
  latestActiveTab,
  loadBuckets,
  setDialog,
  setObjectPage,
  setTestingConnectionId,
}: ConnectionEditorActionsOptions): ConnectionEditorActions {
  return createConnectionEditorActions({
    activeTab,
    api,
    applyConfigSnapshot,
    dialog,
    latestActiveTab,
    loadBuckets,
    setDialog,
    setObjectPage,
    setTestingConnectionId,
  });
}
