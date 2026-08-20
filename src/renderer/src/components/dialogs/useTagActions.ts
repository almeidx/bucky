import {
  type TagActionRunnerOptions,
  type TagActions,
  createTagActions,
} from "./tagSubmitActionRunner.js";

type TagActionsOptions = TagActionRunnerOptions;

export type { TagActions } from "./tagSubmitActionRunner.js";

export function useTagActions({
  api,
  dialog,
  latestActiveTab,
  setDialog,
  setObjectPage,
}: TagActionsOptions): TagActions {
  return createTagActions({ api, dialog, latestActiveTab, setDialog, setObjectPage });
}
