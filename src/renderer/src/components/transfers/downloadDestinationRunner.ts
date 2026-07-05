import {
  type DownloadDestinationActions,
  type DownloadDestinationActionsOptions,
  type DownloadDestinationApi,
} from "./downloadDestinationActionTypes.js";
import { createDownloadDirectoryDestinationAction } from "./downloadDirectoryDestinationAction.js";
import { createDownloadFileDestinationAction } from "./downloadFileDestinationAction.js";

export type { DownloadDestinationActions, DownloadDestinationApi };

export function createDownloadDestinationActions({
  api,
  dialog,
  snapshot,
  closeStaleDownloadDialog,
  setDialog,
  setObjectPage,
}: DownloadDestinationActionsOptions): DownloadDestinationActions {
  return {
    chooseDownloadDestination: createDownloadDirectoryDestinationAction({
      api,
      closeStaleDownloadDialog,
      dialog,
      setDialog,
      setObjectPage,
      snapshot,
    }),
    chooseDownloadFileDestination: createDownloadFileDestinationAction({
      api,
      closeStaleDownloadDialog,
      dialog,
      setDialog,
      setObjectPage,
      snapshot,
    }),
  };
}
