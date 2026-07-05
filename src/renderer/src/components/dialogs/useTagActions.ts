import {
  createTagActions,
  type TagActions,
  type TagActionRunnerOptions,
} from "./objectDetailSubmitActionRunner.js";

type TagActionsOptions = TagActionRunnerOptions;

export type { TagActions } from "./objectDetailSubmitActionRunner.js";

export function useTagActions({
  api,
  dialog,
  latestActiveTab,
  setDialog,
  setObjectPage,
}: TagActionsOptions): TagActions {
  return createTagActions({ api, dialog, latestActiveTab, setDialog, setObjectPage });
}
