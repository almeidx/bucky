import {
  createConnectionImportActions,
  type ConnectionImportActionRunnerOptions,
  type ConnectionImportActions,
} from "./connectionImportActionRunner.js";

type ConnectionImportActionsOptions = ConnectionImportActionRunnerOptions;

export type { ConnectionImportActions } from "./connectionImportActionRunner.js";

export function useConnectionImportActions({
  api,
  applyConfigSnapshot,
  setDialog,
  setObjectPage,
}: ConnectionImportActionsOptions): ConnectionImportActions {
  return createConnectionImportActions({ api, applyConfigSnapshot, setDialog, setObjectPage });
}
