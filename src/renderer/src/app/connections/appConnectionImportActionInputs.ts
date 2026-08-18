import type { AppConnectionActionsOptions } from "./appConnectionActionTypes.js";
import type { useConnectionImportActions } from "./useConnectionImportActions.js";

type ConnectionImportOptions = Parameters<typeof useConnectionImportActions>[0];

export function buildConnectionImportOptions({
  api,
  setters,
  snapshotActions,
}: AppConnectionActionsOptions): ConnectionImportOptions {
  return {
    api,
    applyConfigSnapshot: snapshotActions.applyConfigSnapshot,
    latestSnapshot: snapshotActions.latestSnapshot,
    setDialog: setters.setDialog,
    setObjectPage: setters.setObjectPage,
  };
}
