import { createOptimisticDeleteActionRunner } from "./optimisticDeleteActionRunner.js";
import type {
  OptimisticDeleteActions,
  OptimisticDeleteActionsOptions,
} from "./optimisticDeleteActionTypes.js";

export type {
  OptimisticDeleteActions,
  OptimisticDeleteApi,
} from "./optimisticDeleteActionTypes.js";

export function useOptimisticDeleteActions(
  options: OptimisticDeleteActionsOptions,
): OptimisticDeleteActions {
  return createOptimisticDeleteActionRunner(options);
}
