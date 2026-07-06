import { createLoadAllActions, type LoadAllActionRunnerOptions } from "./loadAllActionRunner.js";
import type { LoadAllActions } from "./loadAllTypes.js";

export type { LoadAllActions } from "./loadAllTypes.js";

export function useLoadAllActions(options: LoadAllActionRunnerOptions): LoadAllActions {
  return createLoadAllActions(options);
}
