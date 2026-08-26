import type { RendererSnapshot } from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { DownloadAttemptState } from "../../state/requestLifecycleStore.js";
import {
  downloadConfirmationDestinationIntent,
  downloadConfirmationDestinationSelectionFailedStatus,
} from "./downloadConfirmationState.js";
import type { DownloadDestinationApi } from "./downloadDestinationRunner.js";
import { failedDownloadDialog } from "./downloadDestinationState.js";
import type { DownloadStaleGuards } from "./downloadStaleGuards.js";
import { advanceDownloadAttempt } from "./downloadAttemptLifecycle.js";

type DownloadDialogState = Extract<DialogState, { kind: "download" }>;

export type DownloadConfirmationDestinationApi = DownloadDestinationApi;

export type DownloadConfirmationDestinationResolution =
  | { kind: "aborted" }
  | { kind: "selected"; destination: string };

interface DownloadConfirmationDestinationOptions {
  api: DownloadConfirmationDestinationApi;
  attempt: DownloadAttemptState;
  dialog: DownloadDialogState;
  snapshot?: RendererSnapshot;
  staleGuards: DownloadStaleGuards;
  setDialog(update: DialogStateUpdater): void;
}

export async function resolveDownloadConfirmationDestination({
  api,
  attempt,
  dialog,
  snapshot,
  staleGuards,
  setDialog,
}: DownloadConfirmationDestinationOptions): Promise<DownloadConfirmationDestinationResolution> {
  const source = dialog.source;
  if (staleGuards.closeStaleDownloadDialog(source)) {
    return { kind: "aborted" };
  }

  const destinationIntent = downloadConfirmationDestinationIntent(
    dialog,
    snapshot?.config.defaultDownloadDirectory,
  );
  if (destinationIntent.kind === "selected") {
    return { kind: "selected", destination: destinationIntent.destination };
  }

  let selected: string | undefined;
  try {
    advanceDownloadAttempt(
      attempt,
      destinationIntent.kind === "choose-file" ? "choosing-file" : "choosing-directory",
    );
    selected =
      destinationIntent.kind === "choose-file"
        ? await api.chooseSavePath(destinationIntent.defaultPath)
        : await api.chooseDirectory(destinationIntent.defaultDirectory);
  } catch (error) {
    if (staleGuards.closeStaleDownloadDialog(source)) {
      return { kind: "aborted" };
    }
    const failure = downloadConfirmationDestinationSelectionFailedStatus(error);
    setDialog((current) => failedDownloadDialog(current, dialog, failure));
    return { kind: "aborted" };
  }

  if (staleGuards.closeStaleDownloadDialog(source) || !selected) {
    return { kind: "aborted" };
  }

  return { kind: "selected", destination: selected };
}
