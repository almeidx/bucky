import type {
  ConnectionRemovalActionRunnerOptions,
  ConnectionRemovalActions,
} from "./connectionRemovalActionTypes.js";
import { createConfirmRemoveConnectionAction } from "./connectionRemovalConfirmationActions.js";
export type {
  ConnectionRemovalActionRunnerOptions,
  ConnectionRemovalActions,
  ConnectionRemovalApi,
} from "./connectionRemovalActionTypes.js";

type ConnectionRemovalActionsOptions = ConnectionRemovalActionRunnerOptions;

export function useConnectionRemovalActions(
  options: ConnectionRemovalActionsOptions,
): ConnectionRemovalActions {
  return createConnectionRemovalActions(options);
}

export function createConnectionRemovalActions(
  options: ConnectionRemovalActionRunnerOptions,
): ConnectionRemovalActions {
  return {
    confirmRemoveConnection: createConfirmRemoveConnectionAction(options),
  };
}
