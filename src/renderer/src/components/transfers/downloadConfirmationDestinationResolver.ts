import type { RendererSnapshot } from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  downloadConfirmationDestinationIntent,
  downloadConfirmationDestinationSelectionFailedStatus,
} from "./downloadConfirmationState.js";
import type { DownloadDestinationApi } from "./downloadDestinationRunner.js";
import type { DownloadStaleGuards } from "./downloadStaleGuards.js";

type DownloadDialogState = Extract<DialogState, { kind: "download" }>;

export type DownloadConfirmationDestinationApi = DownloadDestinationApi;

export type DownloadConfirmationDestinationResolution =
  | { kind: "aborted" }
  | { kind: "selected"; destination: string };

interface DownloadConfirmationDestinationOptions {
  api: DownloadConfirmationDestinationApi;
  dialog: DownloadDialogState;
  snapshot?: RendererSnapshot;
  staleGuards: DownloadStaleGuards;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export async function resolveDownloadConfirmationDestination({
  api,
  dialog,
  snapshot,
  staleGuards,
  setDialog,
  setObjectPage,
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
    selected =
      destinationIntent.kind === "choose-file"
        ? await api.chooseSavePath(destinationIntent.defaultPath)
        : await api.chooseDirectory(destinationIntent.defaultDirectory);
  } catch (error) {
    if (staleGuards.closeStaleDownloadDialog(source)) {
      return { kind: "aborted" };
    }
    const failure = downloadConfirmationDestinationSelectionFailedStatus(error);
    setDialog((current) =>
      current.kind === "download" ? { ...current, error: failure } : current,
    );
    setObjectPage((current) => ({
      ...current,
      status: failure,
    }));
    return { kind: "aborted" };
  }

  if (staleGuards.closeStaleDownloadDialog(source) || !selected) {
    return { kind: "aborted" };
  }

  return { kind: "selected", destination: selected };
}
