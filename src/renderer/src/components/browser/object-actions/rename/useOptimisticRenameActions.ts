import {
  createOptimisticRenameActionRunner,
  type OptimisticRenameActions,
  type OptimisticRenameActionsOptions,
} from "./optimisticRenameActionRunner.js";

export type {
  OptimisticRenameActions,
  OptimisticRenameApi,
} from "./optimisticRenameActionRunner.js";

export function useOptimisticRenameActions(
  options: OptimisticRenameActionsOptions,
): OptimisticRenameActions {
  return createOptimisticRenameActionRunner(options);
}
