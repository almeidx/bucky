import {
  createConnectionEditorActions,
  type ConnectionEditorActions,
  type ConnectionEditorActionRunnerOptions,
} from "./connectionEditorActionRunner.js";

type ConnectionEditorActionsOptions = ConnectionEditorActionRunnerOptions;

export type { ConnectionEditorActions } from "./connectionEditorActionRunner.js";

export function useConnectionEditorActions(
  options: ConnectionEditorActionsOptions,
): ConnectionEditorActions {
  return createConnectionEditorActions(options);
}
