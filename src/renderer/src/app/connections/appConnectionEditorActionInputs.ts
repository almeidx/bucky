import type { AppConnectionActionBuilderOptions } from "./appConnectionActionTypes.js";
import type { useConnectionEditorActions } from "./useConnectionEditorActions.js";

type ConnectionEditorOptions = Parameters<typeof useConnectionEditorActions>[0];

export function buildConnectionEditorOptions({
  activeTab,
  api,
  bucketActions,
  dialog,
  setters,
  snapshotActions,
}: AppConnectionActionBuilderOptions): ConnectionEditorOptions {
  return {
    activeTab,
    api,
    dialog,
    applyConfigSnapshot: snapshotActions.applyConfigSnapshot,
    latestActiveTab: snapshotActions.latestActiveTab,
    loadBuckets: bucketActions.loadBuckets,
    setDialog: setters.setDialog,
    setObjectPage: setters.setObjectPage,
    setTestingConnectionId: setters.setTestingConnectionId,
  };
}
