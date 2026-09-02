import { downloadSelectionRoot } from "../../../../shared/modelLocalPaths.js";
import type { DownloadRequest } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DownloadDialogState } from "../../state/dialogState.js";
import { localDownloadPath } from "./downloadPathHelpers.js";
import type { DownloadSelection } from "./downloadRequestSelectionState.js";

export type DownloadRequestIntent =
  | { kind: "open-dialog"; dialog: DownloadDialogState }
  | {
      kind: "check-target";
      optionsDialog: DownloadDialogState;
      startRequest: DownloadRequest;
      targetPath: string;
    };

export interface InitialDownloadRequestIntentInput {
  alwaysAskDownloadDirectory?: boolean;
  defaultDestination: string;
  forceOptions?: boolean;
  selection: DownloadSelection;
  source: DialogSource;
}

export function initialDownloadRequestIntent({
  alwaysAskDownloadDirectory = false,
  defaultDestination,
  forceOptions = false,
  selection,
  source,
}: InitialDownloadRequestIntentInput): DownloadRequestIntent {
  if (defaultDestination && !alwaysAskDownloadDirectory && !forceOptions) {
    const optionsDialog = downloadOptionsDialogState(selection, source, defaultDestination);
    if (selection.keys.length !== 1 || selection.prefixes.length > 0) {
      return { kind: "open-dialog", dialog: optionsDialog };
    }
    const [singleKey] = selection.keys;
    return {
      kind: "check-target",
      optionsDialog,
      startRequest: defaultDownloadStartRequest(selection, source, defaultDestination),
      targetPath: localDownloadPath(
        defaultDestination,
        singleKey!,
        downloadSelectionRoot(selection.keys, selection.prefixes),
      ),
    };
  }
  return {
    kind: "open-dialog",
    dialog: downloadDialogState({
      alwaysAsk: alwaysAskDownloadDirectory,
      defaultDestination,
      selection,
      source,
    }),
  };
}

export function defaultDownloadStartRequest(
  selection: DownloadSelection,
  source: DialogSource,
  defaultDestination: string,
): DownloadRequest {
  return {
    connectionId: source.connectionId,
    bucket: source.bucket,
    keys: selection.keys,
    prefixes: selection.prefixes,
    destination: defaultDestination,
    destinationKind: "directory",
    pathLayout: "selection",
    conflictPolicy: "ask",
  };
}

export function downloadDialogState({
  alwaysAsk,
  defaultDestination,
  selection,
  source,
}: {
  alwaysAsk: boolean;
  defaultDestination: string;
  selection: DownloadSelection;
  source: DialogSource;
}): DownloadDialogState {
  return {
    kind: "download",
    keys: selection.keys,
    prefixes: selection.prefixes,
    source,
    destination: defaultDestination,
    destinationKind: "directory",
    pathLayout: "selection",
    conflictPolicy: "rename",
    rememberDefault: !defaultDestination,
    alwaysAsk,
  };
}

export function downloadOptionsDialogState(
  selection: DownloadSelection,
  source: DialogSource,
  defaultDestination: string,
): DownloadDialogState {
  return {
    ...downloadDialogState({
      alwaysAsk: false,
      defaultDestination,
      selection,
      source,
    }),
    rememberDefault: false,
  };
}
