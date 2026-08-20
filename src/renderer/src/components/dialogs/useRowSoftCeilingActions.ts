import {
  createRowSoftCeilingActions,
  type RowSoftCeilingActions,
  type RowSoftCeilingActionRunnerOptions,
} from "./rowSoftCeilingActionRunner.js";

type RowSoftCeilingActionsOptions = RowSoftCeilingActionRunnerOptions;

export type { RowSoftCeilingActions } from "./rowSoftCeilingActionRunner.js";

export function useRowSoftCeilingActions(
  options: RowSoftCeilingActionsOptions,
): RowSoftCeilingActions {
  return createRowSoftCeilingActions(options);
}
