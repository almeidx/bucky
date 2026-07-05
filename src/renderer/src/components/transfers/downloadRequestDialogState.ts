import type { DownloadDialogState } from "../../state/dialogState.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DownloadSelection } from "./downloadRequestSelectionState.js";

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
