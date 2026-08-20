import {
  type TagActionRunnerOptions,
  type TagActions,
  createTagActions,
} from "./tagSubmitActionRunner.js";

type TagActionsOptions = TagActionRunnerOptions;

export type { TagActions } from "./tagSubmitActionRunner.js";

export function useTagActions(options: TagActionsOptions): TagActions {
  return createTagActions(options);
}
