import {
  type MetadataActionRunnerOptions,
  type MetadataActions,
  createMetadataActions,
} from "./metadataSubmitActionRunner.js";

type MetadataActionsOptions = MetadataActionRunnerOptions;

export type { MetadataActions } from "./metadataSubmitActionRunner.js";

export function useMetadataActions(options: MetadataActionsOptions): MetadataActions {
  return createMetadataActions(options);
}
