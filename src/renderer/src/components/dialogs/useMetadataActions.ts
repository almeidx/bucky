import {
  createMetadataActions,
  type MetadataActions,
  type MetadataActionRunnerOptions,
} from "./objectDetailSubmitActionRunner.js";

type MetadataActionsOptions = MetadataActionRunnerOptions;

export type { MetadataActions } from "./objectDetailSubmitActionRunner.js";

export function useMetadataActions({
  api,
  dialog,
  latestActiveTab,
  setDialog,
  setObjectPage,
}: MetadataActionsOptions): MetadataActions {
  return createMetadataActions({ api, dialog, latestActiveTab, setDialog, setObjectPage });
}
