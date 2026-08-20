import type {
  DownloadDestinationActions,
  DownloadDestinationActionsOptions,
  DownloadDestinationApi,
} from "./downloadDestinationActionTypes.js";
import { createDownloadDirectoryDestinationAction } from "./downloadDirectoryDestinationAction.js";
import { createDownloadFileDestinationAction } from "./downloadFileDestinationAction.js";

export type { DownloadDestinationActions, DownloadDestinationApi };

export function createDownloadDestinationActions(
  options: DownloadDestinationActionsOptions,
): DownloadDestinationActions {
  return {
    chooseDownloadDestination: createDownloadDirectoryDestinationAction(options),
    chooseDownloadFileDestination: createDownloadFileDestinationAction(options),
  };
}
