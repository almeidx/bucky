import type { DownloadDialogState } from "../../state/dialogState.js";

export interface DownloadConfirmationPreferencesUpdate {
  alwaysAskDownloadDirectory: boolean;
  defaultDownloadDirectory?: string;
}

interface DownloadConfirmationPreferencesUpdateOptions {
  alwaysAskDownloadDirectory?: boolean;
  defaultDownloadDirectory?: string;
  destination: string;
  dialog: DownloadDialogState;
}

export function downloadConfirmationPreferencesUpdate({
  alwaysAskDownloadDirectory = false,
  defaultDownloadDirectory,
  destination,
  dialog,
}: DownloadConfirmationPreferencesUpdateOptions):
  | DownloadConfirmationPreferencesUpdate
  | undefined {
  const canStoreDestination = dialog.destinationKind === "directory";
  const shouldStoreDestination = canStoreDestination && dialog.rememberDefault;
  const alwaysAskChanged = dialog.alwaysAsk !== alwaysAskDownloadDirectory;
  if (!shouldStoreDestination && !alwaysAskChanged) {
    return undefined;
  }
  return {
    alwaysAskDownloadDirectory: dialog.alwaysAsk,
    defaultDownloadDirectory: shouldStoreDestination ? destination : defaultDownloadDirectory,
  };
}
