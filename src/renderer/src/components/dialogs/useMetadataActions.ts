import {
  type MetadataActionRunnerOptions,
  type MetadataActions,
  createMetadataActions,
} from "./metadataSubmitActionRunner.js";

type MetadataActionsOptions = MetadataActionRunnerOptions;

export type { MetadataActions } from "./metadataSubmitActionRunner.js";

export function useMetadataActions({
  api,
  dialog,
  latestActiveTab,
  setDialog,
  setObjectPage,
}: MetadataActionsOptions): MetadataActions {
  return createMetadataActions({ api, dialog, latestActiveTab, setDialog, setObjectPage });
}
