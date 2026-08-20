import {
  type PresignActionRunnerOptions,
  type PresignActions,
  createPresignActions,
} from "./presignSubmitActionRunner.js";

type PresignActionsOptions = PresignActionRunnerOptions;

export type { PresignActions } from "./presignSubmitActionRunner.js";

export function usePresignActions({
  api,
  dialog,
  latestActiveTab,
  setDialog,
  setObjectPage,
}: PresignActionsOptions): PresignActions {
  return createPresignActions({ api, dialog, latestActiveTab, setDialog, setObjectPage });
}
