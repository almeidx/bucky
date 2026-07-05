import {
  type ConnectionRemovalActionRunnerOptions,
  type ConnectionRemovalActions,
} from "./connectionRemovalActionTypes.js";
import { createConfirmRemoveConnectionAction } from "./connectionRemovalConfirmationActions.js";

export type {
  ConnectionRemovalActionRunnerOptions,
  ConnectionRemovalActions,
  ConnectionRemovalApi,
} from "./connectionRemovalActionTypes.js";

export function createConnectionRemovalActions(
  options: ConnectionRemovalActionRunnerOptions,
): ConnectionRemovalActions {
  return {
    confirmRemoveConnection: createConfirmRemoveConnectionAction(options),
  };
}
