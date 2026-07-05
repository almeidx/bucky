import {
  createPresignActions,
  type PresignActions,
  type PresignActionRunnerOptions,
} from "./objectDetailSubmitActionRunner.js";

type PresignActionsOptions = PresignActionRunnerOptions;

export type { PresignActions } from "./objectDetailSubmitActionRunner.js";

export function usePresignActions({
  api,
  dialog,
  latestActiveTab,
  setDialog,
  setObjectPage,
}: PresignActionsOptions): PresignActions {
  return createPresignActions({ api, dialog, latestActiveTab, setDialog, setObjectPage });
}
