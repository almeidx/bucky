import { createOptimisticRenameActionRunner } from "./optimisticRenameActionRunner.js";
import type {
  OptimisticRenameActions,
  OptimisticRenameActionsOptions,
} from "./optimisticRenameActionTypes.js";

export function useOptimisticRenameActions(
  options: OptimisticRenameActionsOptions,
): OptimisticRenameActions {
  return createOptimisticRenameActionRunner(options);
}
