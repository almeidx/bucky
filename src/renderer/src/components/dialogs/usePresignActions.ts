import {
  type PresignActionRunnerOptions,
  type PresignActions,
  createPresignActions,
} from "./presignSubmitActionRunner.js";

type PresignActionsOptions = PresignActionRunnerOptions;

export type { PresignActions } from "./presignSubmitActionRunner.js";

export function usePresignActions(options: PresignActionsOptions): PresignActions {
  return createPresignActions(options);
}
