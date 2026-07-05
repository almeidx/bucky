import type { ObjectDeleteActions, ObjectDeleteActionsOptions } from "./objectDeleteActionTypes.js";
import { createConfirmObjectDeleteAction } from "./objectDeleteConfirmActions.js";
import { createRequestObjectDeleteAction } from "./objectDeleteRequestActions.js";

export type {
  ObjectDeleteActions,
  ObjectDeleteActionsOptions,
  ObjectDeleteApi,
} from "./objectDeleteActionTypes.js";

export function createObjectDeleteActions(
  options: ObjectDeleteActionsOptions,
): ObjectDeleteActions {
  return {
    confirmDelete: createConfirmObjectDeleteAction(options),
    requestDelete: createRequestObjectDeleteAction(options),
  };
}
